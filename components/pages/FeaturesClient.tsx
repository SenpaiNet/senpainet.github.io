"use client";

// できること（Features）の詳しいページ。
// 左：開閉できる項目の一覧（開いている項目に縦線の印）。右：その項目の画像。
// 画像は、新しいものが右から重なるように滑り込んで切り替わる。スマホでは、開いた項目の中に画像を出す。
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { buttonClass } from "@/components/Button";
import { KineticWord } from "@/components/motion/Kinetic";

type Feature = {
  id: string;
  title: string;
  body: string;
  points: string[];
  image: string;
  alt: string;
};

export const features: Feature[] = [
  {
    id: "ask",
    title: "書いて、選んで、すぐに相談",
    body:
      "タイトルと内容を書いたら、ハッシュタグのようにカテゴリを選ぶだけ。相談は全国の先輩に出すことも、自分の学校の人だけに出すこともできます。答えてほしい先輩の文系・理系、進路、部活も指定できます。",
    points: ["カテゴリは3つまで選べる", "全国か学内かを選べる", "匿名でも投稿できる", "書きかけの相談は自動で残る"],
    image: "/features/ask.webp",
    alt: "相談を投稿する画面。タイトルと相談の内容の入力欄、カテゴリ、答えてほしい先輩の指定、全国か学内かの選択が並んでいる",
  },
  {
    id: "answers",
    title: "いろいろな先輩から、いろいろな答え",
    body:
      "1つの相談に、文系の先輩も理系の先輩も答えられます。役に立った回答には「参考になった」を付けられ、いちばん役に立った回答はベストアンサーに選べます。",
    points: ["「参考になった」が多い順に並べ替えられる", "ベストアンサーは一番上に表示される", "回答が届くと、マイページでお知らせ"],
    image: "/features/answers.webp",
    alt: "相談への回答の画面。ベストアンサーに選ばれた先輩の回答が一番上にあり、参考になったの数が表示されている",
  },
  {
    id: "profile",
    title: "プロフィールで、どんな先輩かわかる",
    body:
      "学年、文系・理系、部活、学校、卒業生なら大学の何回生か。回答と一緒に表示されるので、自分に近い先輩の話を見つけやすくなります。",
    points: ["回答の数とベストアンサーの数がわかる", "答えられる分野を見て相談できる", "学校名・大学名は見せない設定もできる"],
    image: "/features/profile.webp",
    alt: "先輩のプロフィール画面。卒業年度や大学の回生、自己紹介、回答の数、答えられるカテゴリ、これまでの回答が並んでいる",
  },
];

export function FeaturesClient() {
  const { user } = useAuth();
  const [active, setActive] = useState(0);
  // 切り替えの途中だけ、ひとつ前の画像を下に残す（新しい画像が重なってくる見え方にするため）
  const [prev, setPrev] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // URL の #ask / #answers / #profile で開く項目を決める（トップの「詳しく見る」から来たとき）
  useEffect(() => {
    const fromHash = (scroll: boolean) => {
      const i = features.findIndex((f) => `#${f.id}` === window.location.hash);
      if (i < 0) return;
      setActive(i);
      if (scroll) document.getElementById("features-list")?.scrollIntoView({ block: "start" });
    };
    fromHash(true);
    // 同じページの中で #ask などに移ったとき（ヘッダーやリンクから）
    const onHash = () => fromHash(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function open(i: number) {
    if (i === active) return;
    if (timer.current) clearTimeout(timer.current);
    setPrev(active);
    setActive(i);
    timer.current = setTimeout(() => setPrev(null), 700);
    history.replaceState(null, "", `#${features[i].id}`);
  }

  const cta = [
    { href: "/board/new", label: "先輩に相談する", variant: "accent" as const },
    { href: "/board", label: "相談一覧を見る", variant: "primary" as const },
    user ? { href: "/mypage", label: "自分のプロフィールを見る", variant: "primary" as const } : { href: "/signup", label: "無料で登録する", variant: "primary" as const },
  ];

  const picture = (i: number, className = "") => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={features[i].image} alt={features[i].alt} width={1600} height={900} loading={i === 0 ? "eager" : "lazy"} className={className} />
  );

  return (
    <div className="bg-surface">
      <div className="mx-auto flex max-w-page flex-col gap-10 px-6 pb-24 pt-12 md:px-12 lg:gap-14">
        <div className="flex flex-col gap-2">
          <p className="text-label text-brand">SenpaiNetでできること</p>
          <KineticWord as="p" text="Features" className="font-display text-display-xl text-brand" />
          <h1 className="mt-2 text-h2">相談を書いてから、答えが届くまで</h1>
        </div>

        <div id="features-list" className="grid scroll-mt-24 grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-14">
          {/* 項目の一覧 */}
          <ul className="flex flex-col">
            {features.map((f, i) => {
              const on = i === active;
              return (
                <li key={f.id} id={f.id} className="relative scroll-mt-24 border-b border-line">
                  {/* 開いている項目の印：左端の縦線が伸びる */}
                  <span aria-hidden="true"
                    className="absolute bottom-3 left-0 top-3 w-[3px] origin-top rounded-pill bg-brand transition-transform duration-500 [transition-timing-function:var(--ease-out)]"
                    style={{ transform: on ? "scaleY(1)" : "scaleY(0)" }} />
                  <h2>
                    <button type="button" id={`${f.id}-tab`} aria-expanded={on} aria-controls={`${f.id}-panel`} onClick={() => open(i)}
                      className={`flex min-h-[64px] w-full items-center justify-between gap-4 py-4 pl-5 text-left font-heading text-h3 transition-colors ${on ? "text-ink" : "text-ink-muted hover:text-ink"}`}>
                      {f.title}
                      <ChevronDown size={22} strokeWidth={1.75} aria-hidden="true"
                        className={`flex-none text-brand transition-transform duration-300 ${on ? "rotate-180" : ""}`} />
                    </button>
                  </h2>
                  {/* 高さがなめらかに変わるよう、grid の行の大きさで開閉する */}
                  <div id={`${f.id}-panel`} role="region" aria-labelledby={`${f.id}-tab`} inert={!on}
                    className="grid transition-[grid-template-rows,opacity] duration-500 [transition-timing-function:var(--ease-out)]"
                    style={{ gridTemplateRows: on ? "1fr" : "0fr", opacity: on ? 1 : 0 }}>
                    <div className="overflow-hidden">
                      <div className="flex flex-col gap-4 pb-6 pl-5">
                        <p className="text-body">{f.body}</p>
                        <ul className="flex flex-col gap-2.5 text-label">
                          {f.points.map((pt) => (
                            <li key={pt} className="flex items-center gap-2.5">
                              <span className="flex h-6 w-6 flex-none items-center justify-center rounded-pill bg-brand-soft text-brand">
                                <Check size={14} strokeWidth={2.25} aria-hidden="true" />
                              </span>
                              {pt}
                            </li>
                          ))}
                        </ul>
                        <Link href={cta[i].href} className={buttonClass(cta[i].variant, "group self-start")}>
                          {cta[i].label}
                          <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1" />
                        </Link>
                        {/* スマホ・タブレット：開いた項目の中に画像 */}
                        <div className="overflow-hidden rounded-lg bg-white shadow-card lg:hidden">{picture(i, "h-auto w-full")}</div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* パソコン：右に大きな画像。新しい画像が右から重なってくる */}
          <div className="sticky top-28 hidden lg:block" aria-live="polite">
            <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-white shadow-card">
              {features.map((f, i) => {
                const state = i === active ? "in" : i === prev ? "under" : "off";
                return (
                  <div key={f.id} aria-hidden={i !== active}
                    className={`absolute inset-0 ${state === "in" ? "sn-feature-in z-20" : state === "under" ? "z-10" : "pointer-events-none z-0 opacity-0"}`}>
                    {picture(i, "h-full w-full object-cover")}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <section className="bg-brand">
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-8 px-6 py-20 md:px-12">
          <div className="flex flex-col gap-2">
            <h2 className="text-h2 text-on-brand">その悩み、先輩に相談しよう</h2>
            <p className="text-on-brand">登録は無料です。中学生・高校生も、卒業した先輩も登録できます。</p>
          </div>
          <Link href={user ? "/board" : "/signup"}
            className="inline-flex min-h-[52px] items-center rounded-pill bg-surface px-8 text-[15px] font-bold text-brand-deep no-underline transition-transform hover:text-brand-deep hover:no-underline active:scale-[0.97]">
            {user ? "相談一覧を見る" : "無料で登録する"}
          </Link>
        </div>
      </section>
    </div>
  );
}
