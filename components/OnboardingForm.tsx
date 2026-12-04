"use client";

import { useState } from "react";
import { z } from "zod";
import { Button, ButtonLink } from "./Button";
import { SuccessPanel, chipClass, fieldClass, labelClass, optionalMark, requiredMark } from "./ui";
import { fb } from "@/lib/firebase/client";
import type { Category } from "@/lib/qa/categories";
import type { QaProfile, QaRole } from "@/lib/qa/types";
import { saveProfile } from "@/lib/qa/writes";
import { SchoolPicker, type PickedSchool } from "./SchoolPicker";
import { gradeLabel, yearsOf } from "@/lib/schools";
import {
  clubLabels, graduationMonthFromYear, graduationSchoolYear, isGraduated, pathLabels, streamLabels,
  type ClubType, type PathType, type Stream,
} from "@/lib/profile";

const schema = z.object({
  display_name: z.string().trim().min(1, "表示名を入力してください。").max(20, "表示名は20字までです。"),
  bio: z.string().max(200, "自己紹介は200字までです。"),
});

const univYearOptions = [1, 2, 3, 4, 5, 6, 7];
const monthOptions = Array.from({ length: 12 }, (_, i) => i + 1);

/** 今のプロフィールから、卒業（予定）年月の初期値を決める（古いデータは年度から3月卒業として求める） */
function initialGraduation(profile: QaProfile | null): { year: number | ""; month: number } {
  let m = profile?.graduationMonth ?? null;
  if (!m && profile?.role === "alumni" && profile.graduationYear) m = graduationMonthFromYear(profile.graduationYear);
  if (!m && profile?.role === "student" && profile.entryYear)
    m = graduationMonthFromYear(profile.entryYear + yearsOf(profile.schoolKind) - 1);
  if (!m) return { year: "", month: 3 };
  const [y, mo] = m.split("-").map(Number);
  return { year: y, month: mo };
}

export function OnboardingForm({
  uid,
  email,
  profile,
  privateUniversityName,
  categories,
  schoolYear,
  next,
}: {
  uid: string;
  email: string;
  profile: QaProfile | null;
  privateUniversityName: string | null;
  categories: Category[];
  schoolYear: number;
  next: string;
}) {
  // 保存するとプロフィールが「完成」に変わるので、開いたときの状態で表示を決める
  const [editing] = useState(Boolean(profile?.isProfileComplete));
  const [name, setName] = useState(profile?.displayName ?? "");
  const [gYear, setGYear] = useState<number | "">(() => initialGraduation(profile).year);
  const [gMonth, setGMonth] = useState(() => initialGraduation(profile).month);
  const [path, setPath] = useState<PathType>(profile?.pathType ?? "university");
  const [uyear, setUyear] = useState(profile?.universityYear ?? 1);
  const [univ, setUniv] = useState(privateUniversityName ?? profile?.universityName ?? "");
  const [hideUniv, setHideUniv] = useState(profile ? !profile.universityNamePublic : true);
  const [faculty, setFaculty] = useState(profile?.faculty ?? "");
  const [stream, setStream] = useState<Stream>(profile?.stream ?? "undecided");
  const [club, setClub] = useState<ClubType>(profile?.clubType ?? "none");
  const [clubName, setClubName] = useState(profile?.clubName ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [skills, setSkills] = useState<string[]>(profile?.categories ?? []);
  const [accepting, setAccepting] = useState(profile?.isAccepting ?? true);
  const [isPublic, setIsPublic] = useState(profile?.isPublic ?? true);
  const [school, setSchool] = useState<PickedSchool | null>(
    profile?.schoolId && profile.schoolName ? { id: profile.schoolId, name: profile.schoolName, kind: profile.schoolKind ?? "secondary" } : null,
  );
  const [schoolPublic, setSchoolPublic] = useState(profile?.schoolPublic ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  // 卒業（予定）年月から、在校生か卒業生か・今の学年を決める
  // 学年の数え方・卒業までの年数は、学校の種類で決まる（高校は3年、中高一貫は6年など）
  const years = yearsOf(school?.kind);
  const gradMonth = gYear === "" ? null : `${gYear}-${String(gMonth).padStart(2, "0")}`;
  const graduated = gradMonth !== null && isGraduated(gradMonth);
  const role: QaRole = graduated ? "alumni" : "student";
  const isStudent = !graduated;
  const gradSchoolYear = gradMonth ? graduationSchoolYear(gradMonth) : null;
  const entry = gradSchoolYear === null ? null : gradSchoolYear - years + 1;
  const grade = entry === null ? null : schoolYear - entry + 1;
  // 卒業予定は7年先まで、卒業済みは40年前まで
  const gradYearOptions = Array.from({ length: 48 }, (_, i) => schoolYear + 7 - i);

  const steps = [
    { num: "01", label: "メール確認" },
    { num: "02", label: "プロフィール" },
    { num: "03", label: "完了" },
  ];
  const stepIdx = done ? 2 : 1;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = schema.safeParse({ display_name: name, bio });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (errs[String(i.path[0])] = i.message));
      setErrors(errs);
      return;
    }
    if (!school) {
      setErrors({ school: "学校を選んでください。" });
      document.getElementById("school-field")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!gradMonth || gradSchoolYear === null || entry === null || grade === null) {
      setErrors({ grad: "卒業（予定）の年と月を選んでください。" });
      document.getElementById("grad-field")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (isStudent && grade < 1) {
      setErrors({ grad: `卒業予定の年月を選び直してください（この学校は${years}年制です）。` });
      document.getElementById("grad-field")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setErrors({});
    const f = fb();
    if (!f) return setFormError("Firebase の接続設定がまだありません。");
    setSaving(true);
    const universityName = isStudent ? null : univ.trim() || null;
    try {
      await saveProfile(
        f.db,
        uid,
        {
          displayName: parsed.data.display_name,
          bio: bio.trim() || null,
          role,
          stream,
          clubType: club,
          clubName: clubName.trim() || null,
          isPublic,
          schoolId: school.id,
          schoolName: school.name,
          schoolKind: school.kind,
          schoolPublic,
          isProfileComplete: true,
          categories: isStudent ? [] : skills,
          // 入学年度は、卒業する学年度から学校の年数をさかのぼって求める（学年の表示に使う）
          entryYear: entry,
          graduationYear: isStudent ? null : gradSchoolYear,
          graduationMonth: gradMonth,
          pathType: isStudent ? null : path,
          universityYear: !isStudent && (path === "university" || path === "grad_school") ? uyear : null,
          universityName,
          universityNamePublic: isStudent ? true : !hideUniv,
          faculty: isStudent ? null : faculty.trim() || null,
          isAccepting: isStudent ? false : accepting,
          privateUniversityName: universityName,
        },
        Boolean(profile),
      );
      setSaving(false);
      setDone(true);
    } catch {
      setSaving(false);
      setFormError("保存できませんでした。時間をおいて、もう一度試してください。");
    }
  }

  const stepper = (
    <ol aria-label="登録の手順" className="flex gap-2">
      {steps.map((s, i) => (
        <li key={s.num} className="flex flex-1 flex-col gap-1.5">
          <span className={`block h-1.5 rounded-pill ${i <= stepIdx ? "bg-brand" : "bg-line"}`} />
          <span className={`text-caption font-bold ${i <= stepIdx ? "text-brand-deep" : "text-ink-muted"}`}>
            <span className="font-display">{s.num}</span> {s.label}
          </span>
        </li>
      ))}
    </ol>
  );

  if (done) {
    return (
      <>
        {!editing && stepper}
        <SuccessPanel
          title={editing ? "プロフィールを保存しました" : "登録が完了しました"}
          note={isStudent ? "さっそく先輩に相談してみましょう。" : "後輩の相談に答えてみましょう。"}
        >
          <ButtonLink href={next}>{next.startsWith("/board/new") ? "相談を書く" : next === "/board" ? "相談一覧を見る" : "続ける"}</ButtonLink>
        </SuccessPanel>
      </>
    );
  }

  const card = "flex flex-col gap-6 rounded-lg bg-surface p-6 shadow-card md:p-10";
  const select = `${fieldClass} px-3`;

  return (
    <>
      {!editing && stepper}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className={card}>
          <h2 className="text-[17px] leading-[26px]">基本の情報</h2>

          <div className="flex flex-col gap-2">
            <label htmlFor="name" className={labelClass}>表示名{requiredMark}</label>
            <input id="name" className={fieldClass} maxLength={20} value={name} onChange={(e) => setName(e.target.value)}
              placeholder="ニックネームでもかまいません" aria-invalid={!!errors.display_name} />
            {errors.display_name && <p role="alert" className="text-body-sm text-accent-strong">{errors.display_name}</p>}
            <p className="text-caption text-ink-muted">{email} でログイン中</p>
          </div>

          <div id="school-field" className="flex flex-col gap-2">
            <span className={labelClass}>高校（中高一貫校・高専なども選べます）{requiredMark}</span>
            <SchoolPicker uid={uid} value={school} onChange={(v) => { setSchool(v); setErrors((e) => ({ ...e, school: "" })); }} invalid={!!errors.school} />
            {errors.school && <p role="alert" className="text-body-sm text-accent-strong">{errors.school}</p>}
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-body-sm">
              <input type="checkbox" className="h-[18px] w-[18px] accent-[var(--brand)]" checked={schoolPublic} onChange={(e) => setSchoolPublic(e.target.checked)} />
              相談や回答に学校名を表示する（匿名で投稿したときは表示しません）
            </label>
          </div>

          <div id="grad-field" className="flex flex-wrap items-end gap-4">
            <fieldset className="flex flex-[1_1_260px] flex-col gap-2">
              <legend className={`${labelClass} mb-2`}>卒業年月（これから卒業する人は予定の年月）{requiredMark}</legend>
              <div className="flex gap-2">
                <label htmlFor="grad-year" className="sr-only">卒業した年（予定）</label>
                <select id="grad-year" className={`${select} flex-[3_1_0]`} value={gYear} aria-invalid={!!errors.grad}
                  onChange={(e) => { setGYear(e.target.value === "" ? "" : Number(e.target.value)); setErrors((x) => ({ ...x, grad: "" })); }}>
                  <option value="">年を選ぶ</option>
                  {gradYearOptions.map((y) => <option key={y} value={y}>{y}年</option>)}
                </select>
                <label htmlFor="grad-month" className="sr-only">卒業した月（予定）</label>
                <select id="grad-month" className={`${select} flex-[2_1_0]`} value={gMonth}
                  onChange={(e) => { setGMonth(Number(e.target.value)); setErrors((x) => ({ ...x, grad: "" })); }}>
                  {monthOptions.map((m) => <option key={m} value={m}>{m}月</option>)}
                </select>
              </div>
              {errors.grad && <p role="alert" className="text-body-sm text-accent-strong">{errors.grad}</p>}
            </fieldset>
            <p aria-live="polite" className="flex min-h-[52px] flex-[1_1_220px] items-center gap-2 rounded-md bg-brand-soft px-4 text-label font-normal">
              {gradMonth === null ? (
                <span className="text-ink-muted">卒業年月を選ぶと、学年がわかります</span>
              ) : graduated ? (
                <>卒業生として登録します</>
              ) : grade !== null && grade >= 1 && grade <= years ? (
                <>今は <strong className="font-heading text-[17px]">{gradeLabel(school?.kind ?? "secondary", grade)}</strong>（4月1日に自動で進級）</>
              ) : (
                <span className="text-accent-strong">この学校（{years}年制）では、まだ入学前の年月です</span>
              )}
            </p>
          </div>

          {graduated && (
            <div className="sn-fade flex flex-col gap-4 rounded-md border border-line p-4 md:p-6">
              <h3 className="font-heading text-[17px] font-bold">卒業後の進路</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <label htmlFor="path" className={labelClass}>今の進路{requiredMark}</label>
                  <select id="path" className={select} value={path} onChange={(e) => setPath(e.target.value as PathType)}>
                    {(Object.keys(pathLabels) as PathType[]).map((p) => <option key={p} value={p}>{pathLabels[p]}</option>)}
                  </select>
                </div>
                {(path === "university" || path === "grad_school") && (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="uyear" className={labelClass}>何回生</label>
                    <select id="uyear" className={select} value={uyear} onChange={(e) => setUyear(Number(e.target.value))}>
                      {univYearOptions.map((n) => <option key={n} value={n}>{n === 7 ? "卒業済み・社会人" : `${n}回生`}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <label htmlFor="univ" className={labelClass}>大学名{optionalMark()}</label>
                  <input id="univ" className={fieldClass} value={univ} onChange={(e) => setUniv(e.target.value)} />
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-body-sm">
                    <input type="checkbox" className="h-[18px] w-[18px] accent-[var(--brand)]" checked={hideUniv}
                      onChange={(e) => setHideUniv(e.target.checked)} />
                    大学名はほかの人に見せない
                  </label>
                </div>
                <div className="flex flex-col gap-2">
                  <label htmlFor="faculty" className={labelClass}>学部・学科{optionalMark()}</label>
                  <input id="faculty" className={fieldClass} value={faculty} onChange={(e) => setFaculty(e.target.value)}
                    placeholder="例：理工学部 情報工学科" />
                </div>
              </div>
            </div>
          )}

          <fieldset className="flex flex-col gap-2.5">
            <legend className={`${labelClass} mb-1.5`}>文系・理系</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(streamLabels) as Stream[]).map((s) => (
                <button key={s} type="button" aria-pressed={stream === s} onClick={() => setStream(s)} className={chipClass(stream === s)}>
                  {streamLabels[s]}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-2.5">
            <legend className={`${labelClass} mb-1.5`}>部活</legend>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(clubLabels) as ClubType[]).map((c) => (
                <button key={c} type="button" aria-pressed={club === c} onClick={() => setClub(c)} className={chipClass(club === c)}>
                  {clubLabels[c]}
                </button>
              ))}
            </div>
            <label htmlFor="clubname" className="sr-only">部活の名前</label>
            <input id="clubname" className={`${fieldClass} min-h-[48px]`} value={clubName} maxLength={30}
              onChange={(e) => setClubName(e.target.value)} placeholder="部活の名前（任意）例：ハンドボール部" />
          </fieldset>

          <div className="flex flex-col gap-2">
            <label htmlFor="bio" className={labelClass}>ひとこと自己紹介{optionalMark("任意・200字まで")}</label>
            <textarea id="bio" rows={3} maxLength={200} value={bio} onChange={(e) => setBio(e.target.value)}
              className="w-full rounded-md border border-line bg-surface p-4 text-body text-ink" />
            {errors.bio && <p role="alert" className="text-body-sm text-accent-strong">{errors.bio}</p>}
          </div>

          <label className="flex cursor-pointer items-center gap-3 text-label">
            <input type="checkbox" className="h-5 w-5 accent-[var(--brand)]" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
            プロフィールをほかの人に見せる
          </label>
        </div>

        {!isStudent && (
          <div className="flex flex-col gap-4 rounded-lg bg-surface-periwinkle p-6 md:p-10">
            <h2 className="text-[17px] leading-[26px]">先輩として答えられること</h2>
            <p className="text-body-sm">得意なカテゴリを選ぶと、そのカテゴリの相談を後輩が探しやすくなります。</p>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => {
                const on = skills.includes(c.slug);
                return (
                  <button key={c.slug} type="button" aria-pressed={on} className={chipClass(on, { onPanel: true })}
                    onClick={() => setSkills(on ? skills.filter((x) => x !== c.slug) : [...skills, c.slug])}>
                    #{c.name}
                  </button>
                );
              })}
            </div>
            <label className="flex cursor-pointer items-center gap-3 rounded-md bg-surface px-4 py-3.5 text-label">
              <input type="checkbox" className="h-5 w-5 accent-[var(--brand)]" checked={accepting} onChange={(e) => setAccepting(e.target.checked)} />
              今、後輩からの相談を受け付ける
            </label>
          </div>
        )}

        {formError && <p role="alert" className="rounded-md bg-brand-soft p-4 text-body-sm">{formError}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <p className="text-caption text-ink-muted">登録すると利用規約とコミュニティガイドラインに同意したことになります。</p>
          <Button type="submit" variant="accent" disabled={saving} className="min-h-[52px] px-8 text-[15px]">
            {editing ? "保存する" : "登録を完了する"}
          </Button>
        </div>
      </form>
    </>
  );
}
