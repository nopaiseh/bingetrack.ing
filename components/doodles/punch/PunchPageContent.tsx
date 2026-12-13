import Link from "next/link";

const SOURCES = [
  {
    label: "BBC",
    href: "https://www.bbc.com/news/articles/c3y0x4zqzrplo",
  },
  {
    label: "Associated Press",
    href: "https://apnews.com/article/punch-monkey-japan-dies-cb1be432c7124d0c083ed882dac0c4c7",
  },
  {
    label: "The Japan Times",
    href: "https://www.japantimes.co.jp/news/2026/12/11/japan/punch-monkey-dies/",
  },
  {
    label: "The Guardian",
    href: "https://www.theguardian.com/world/2026/dec/11/punch-the-monkey-dies-japan",
  },
  {
    label: "読売新聞",
    href: "https://www.yomiuri.co.jp/national/20261212-GYT1T00121/",
  },
  {
    label: "市川市公式動画",
    href: "https://www.youtube.com/watch?v=sOp_B79pn2s",
  },
] as const;

/**
 * Server-only Punch memorial story. Keep imported only from `lib/doodles/pages.ts`
 * so this Content never ships in the site-wide client bundle.
 */
export default function PunchPageContent() {
  return (
    <div un-flex="~ col" un-gap="8">
      <figure un-m="0" un-flex="~" un-justify="center">
        {/* eslint-disable-next-line @next/next/no-img-element -- self-hosted memorial SVG */}
        <img
          src="/doodles/punch/mark-fullbody.svg"
          alt="Punch 抱着橙色玩偶的插画"
          width={280}
          height={280}
          un-w="full"
          un-max="w-[17.5rem]"
          un-h="auto"
          un-rounded="3xl"
        />
      </figure>

      <div un-flex="~ col" un-gap="4" un-text="fg-secondary" un-leading="relaxed">
        <p>
          Punch 是一只日本猕猴（ニホンザル），2025 年 7
          月出生于千叶县的市川市动植物园（市川市動植物園）。出生后不久，它被母亲拒绝；同群其他猕猴也没有接纳它。饲养员用一只橙色的猩猩玩偶陪伴它——Punch
          很快把玩偶当作慰藉，整日抱在怀里。这段画面传到网上后，它被世界各地的人喜爱。
        </p>
        <p>
          2026 年 12 月 11 日（周五）中午 12:10，Punch
          在园内动物医院去世，年仅一岁。此前它曾出现食欲不振，粪便检查发现巴兰第虫病（balantidiasis）迹象；市川市市长在公开说明中告知了这一消息。饲养员曾进行急救，死因仍待进一步说明。园方把那只玩偶放在了
          Punch 的身旁，并致谢各方的关心与支持。
        </p>
        <p>谨以此站短暂的主题，纪念 Punch，也纪念它怀里那只永远的橙色玩偶。</p>
      </div>

      <section aria-labelledby="punch-sources-heading" un-flex="~ col" un-gap="3">
        <h2 id="punch-sources-heading" un-text="lg fg" un-font="semibold">
          来源
        </h2>
        <ul un-m="0" un-p="0" un-flex="~ col" un-gap="2" un-list="none">
          {SOURCES.map((source) => (
            <li key={source.href}>
              <a
                href={source.href}
                className="focus-ring"
                un-text="[var(--accent-hover)]"
                un-underline="~"
                un-underline-offset="4"
                un-rounded="sm"
                rel="noreferrer"
                target="_blank"
              >
                {source.label}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <p un-text="sm fg-subtle">
        <Link href="/" className="focus-ring" un-underline="~" un-rounded="sm" un-underline-offset="4">
          返回首页
        </Link>
      </p>
    </div>
  );
}
