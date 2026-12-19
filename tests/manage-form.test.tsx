import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import MediaForm from "@/app/(admin)/manage/media/MediaForm";
import ReferenceForm from "@/app/(admin)/manage/references/ReferenceForm";
vi.mock("@/app/(admin)/manage/actions", () => ({
  saveMedia: vi.fn(async () => ({ error: "保存失败，请重试。" })),
  deleteMedia: vi.fn(),
}));
vi.mock("@/app/(admin)/manage/reference-actions", () => ({
  saveReference: vi.fn(async () => ({ error: "名称已经存在。" })),
  deleteReference: vi.fn(),
  searchChoices: vi.fn(),
}));

it("媒体保存失败后保留已填写资料与未保存提示", async () => {
  const user = userEvent.setup();
  render(<MediaForm />);
  await user.type(screen.getByLabelText("中文标题", { exact: true }), "不能丢失的标题");
  await user.click(screen.getByRole("button", { name: "保存" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("保存失败");
  expect(screen.getByLabelText("中文标题", { exact: true })).toHaveValue("不能丢失的标题");
  expect(screen.getByText("有未保存的更改")).toBeInTheDocument();
});

it("媒体保存失败提示不在 .edit-frame 内，避免 fixed 相对容器定位", async () => {
  const user = userEvent.setup();
  const { container } = render(<MediaForm />);
  await user.type(screen.getByLabelText("中文标题", { exact: true }), "触发失败");
  await user.click(screen.getByRole("button", { name: "保存" }));
  const alert = await screen.findByRole("alert");
  const frame = container.querySelector(".edit-frame");
  expect(frame).toBeTruthy();
  expect(frame!.contains(alert)).toBe(false);
});
it("关联资料命名冲突后保留用户输入", async () => {
  const user = userEvent.setup();
  render(<ReferenceForm kind="genres" />);
  await user.type(screen.getByLabelText("名称", { exact: true }), "剧情");
  await user.click(screen.getByRole("button", { name: "保存资料" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("名称已经存在");
  expect(screen.getByLabelText("名称", { exact: true })).toHaveValue("剧情");
});

it("电影和单集由评分决定观看状态，电视节目和季显示只读说明", () => {
  const { unmount } = render(<MediaForm initialType="movie" />);
  expect(screen.queryByRole("combobox", { name: "观看状态" })).not.toBeInTheDocument();
  const rating = screen.getByLabelText(/评分/);
  expect(rating).toHaveAccessibleDescription(/没看过.*填写评分即标为看过/);
  fireEvent.change(rating, { target: { value: "0" } });
  expect(rating).toHaveAccessibleDescription(/看过.*已评分，保存为看过/);
  fireEvent.change(rating, { target: { value: "" } });

  // 切换为电视节目
  fireEvent.change(screen.getByLabelText("类型"), { target: { value: "tv_show" } });
  expect(screen.queryByRole("combobox", { name: "观看状态" })).not.toBeInTheDocument();
  expect(screen.getByText(/电视节目的观看状态由下属单集自动汇总决定/)).toBeInTheDocument();

  // 切换为季
  fireEvent.change(screen.getByLabelText("类型"), { target: { value: "tv_season" } });
  expect(screen.queryByRole("combobox", { name: "观看状态" })).not.toBeInTheDocument();
  expect(screen.getByText(/季的观看状态由下属单集自动汇总决定/)).toBeInTheDocument();

  // 切换为单集
  fireEvent.change(screen.getByLabelText("类型"), { target: { value: "tv_episode" } });
  expect(screen.queryByRole("combobox", { name: "观看状态" })).not.toBeInTheDocument();
  expect(screen.getByLabelText(/评分/)).toBeInTheDocument();
  unmount();

  render(<MediaForm initialType="tv_show" />);
  expect(screen.queryByRole("combobox", { name: "观看状态" })).not.toBeInTheDocument();
  expect(screen.getByText(/电视节目的观看状态由下属单集自动汇总决定/)).toBeInTheDocument();
});

it("季与单集都不提交封面地址，电影和电视节目仍可编辑", () => {
  const { container, unmount } = render(<MediaForm initialType="movie" />);
  const cover = screen.getByLabelText("TMDB 海报路径");
  fireEvent.change(cover, { target: { value: "https://image.tmdb.org/t/p/w500/poster.jpg" } });
  fireEvent.change(screen.getByLabelText("类型"), { target: { value: "tv_season" } });
  expect(screen.queryByLabelText("TMDB 海报路径")).not.toBeInTheDocument();
  expect(screen.queryByPlaceholderText("https://image.tmdb.org/t/p/original/…")).not.toBeInTheDocument();
  expect(screen.queryByRole("img", { name: "封面预览" })).not.toBeInTheDocument();
  expect(container.querySelector('input[name="cover_url"]')).toBeNull();
  fireEvent.change(screen.getByLabelText("类型"), { target: { value: "movie" } });
  expect(screen.getByLabelText("TMDB 海报路径")).toHaveValue("https://image.tmdb.org/t/p/w500/poster.jpg");
  fireEvent.change(screen.getByLabelText("类型"), { target: { value: "tv_episode" } });
  expect(screen.queryByLabelText("TMDB 海报路径")).not.toBeInTheDocument();
  expect(screen.queryByPlaceholderText("https://image.tmdb.org/t/p/original/…")).not.toBeInTheDocument();
  expect(screen.queryByRole("img", { name: "封面预览" })).not.toBeInTheDocument();
  expect(container.querySelector('input[name="cover_url"]')).toBeNull();
  fireEvent.change(screen.getByLabelText("类型"), { target: { value: "tv_show" } });
  expect(screen.getByLabelText("TMDB 海报路径")).toHaveValue("https://image.tmdb.org/t/p/w500/poster.jpg");
  unmount();

  const episode = render(
    <MediaForm
      initialType="tv_episode"
      lockType
      item={{
        id: "ep-1",
        type: "tv_episode",
        title: "启程",
        alternate_title: null,
        summary: null,
        cover_url: "https://image.tmdb.org/t/p/w500/still.jpg",
        release_date: "2024-01-01",
        runtime: 40,
        parent_id: "season-1",
        previous_parent_id: null,
        number: 1,
        disc_number: null,
        status: "want_to_watch",
        rating: null,
        genres: [],
        languages: [],
        regions: [],
        actors: [],
        directors: [],
        artists: [],
        lyricists: [],
        composers: [],
        arrangers: [],
        producers: [],
        featured: [],
        authors: [],
        page_count: null,
        publisher: null,
        isbn: null,
        label: null,
      }}
    />,
  );
  expect(screen.queryByLabelText(/封面/)).not.toBeInTheDocument();
  expect(screen.queryByLabelText("TMDB 海报路径")).not.toBeInTheDocument();
  expect(screen.queryByRole("img", { name: "封面预览" })).not.toBeInTheDocument();
  expect(episode.container.querySelector('input[name="cover_url"]')).toBeNull();
  episode.unmount();

  const season = render(
    <MediaForm
      initialType="tv_season"
      lockType
      item={{
        id: "season-1",
        type: "tv_season",
        title: "第一季",
        alternate_title: null,
        summary: null,
        cover_url: "https://image.tmdb.org/t/p/w500/season.jpg",
        release_date: null,
        runtime: null,
        parent_id: "show-1",
        previous_parent_id: null,
        number: 1,
        disc_number: null,
        status: "want_to_watch",
        rating: null,
        genres: [],
        languages: [],
        regions: [],
        actors: [],
        directors: [],
        artists: [],
        lyricists: [],
        composers: [],
        arrangers: [],
        producers: [],
        featured: [],
        authors: [],
        page_count: null,
        publisher: null,
        isbn: null,
        label: null,
      }}
    />,
  );
  expect(screen.queryByLabelText("TMDB 海报路径")).not.toBeInTheDocument();
  expect(screen.queryByRole("img", { name: "封面预览" })).not.toBeInTheDocument();
  expect(screen.queryByText("无海报")).not.toBeInTheDocument();
  expect(season.container.querySelector('input[name="cover_url"]')).toBeNull();
});

it("lockType 为真时锁定媒体类型，不展示分段切换控件", () => {
  render(<MediaForm initialType="tv_episode" lockType={true} />);
  expect(screen.queryByRole("tablist", { name: "媒体类型快捷选择" })).not.toBeInTheDocument();
  expect(screen.getByText("媒体类型")).toBeInTheDocument();
  expect(screen.getAllByText("单集").length).toBeGreaterThan(0);
});

it("海报预览只使用 TMDB 文件名，不把输入原文当成图片地址", () => {
  render(<MediaForm initialType="movie" />);
  const cover = screen.getByLabelText("TMDB 海报路径");
  fireEvent.change(cover, { target: { value: "javascript:alert(1)" } });
  expect(screen.queryByRole("img", { name: "封面预览" })).not.toBeInTheDocument();
  fireEvent.change(cover, { target: { value: "https://evil.example/t/p/a.jpg" } });
  expect(screen.queryByRole("img", { name: "封面预览" })).not.toBeInTheDocument();
  fireEvent.change(cover, { target: { value: "https://image.tmdb.org/t/p/w500/poster.jpg" } });
  expect(screen.getByRole("img", { name: "封面预览" })).toHaveAttribute(
    "src",
    "https://image.tmdb.org/t/p/w500/poster.jpg",
  );
  expect(cover).toHaveValue("https://image.tmdb.org/t/p/w500/poster.jpg");
});

/** 字面量分号会变成文本节点，出现在管理页顶部。 */
function hasStraySemicolon(container: HTMLElement) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.textContent?.trim() === ";") return true;
    node = walker.nextNode();
  }
  return false;
}

it("电影和电视节目展示演职员与海报，季和单集不展示海报，页面没有多余分号", () => {
  const { container: movie, unmount: unmount1 } = render(<MediaForm initialType="movie" />);
  expect(screen.getByRole("heading", { name: "演职员" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "海报与图片" })).toBeInTheDocument();
  expect(screen.getByLabelText("TMDB 海报路径")).toBeInTheDocument();
  expect(hasStraySemicolon(movie)).toBe(false);
  unmount1();

  const { container: show, unmount: unmount2 } = render(<MediaForm initialType="tv_show" />);
  expect(screen.getByRole("heading", { name: "演职员" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "海报与图片" })).toBeInTheDocument();
  expect(screen.getByLabelText("TMDB 海报路径")).toBeInTheDocument();
  expect(hasStraySemicolon(show)).toBe(false);
  unmount2();

  const { container: season, unmount: unmount3 } = render(<MediaForm initialType="tv_season" />);
  expect(screen.queryByRole("heading", { name: "演职员" })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "海报与图片" })).not.toBeInTheDocument();
  expect(screen.queryByLabelText("TMDB 海报路径")).not.toBeInTheDocument();
  expect(screen.queryByRole("img", { name: "封面预览" })).not.toBeInTheDocument();
  expect(hasStraySemicolon(season)).toBe(false);
  unmount3();

  const { container: episode } = render(<MediaForm initialType="tv_episode" />);
  expect(screen.queryByRole("heading", { name: "演职员" })).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "海报与图片" })).not.toBeInTheDocument();
  expect(screen.queryByLabelText("TMDB 海报路径")).not.toBeInTheDocument();
  expect(screen.queryByRole("img", { name: "封面预览" })).not.toBeInTheDocument();
  expect(screen.getByText(/单集只填文字资料/)).toBeInTheDocument();
  expect(hasStraySemicolon(episode)).toBe(false);
});

it("季和单集编号输入框拥有正确无歧义的无障碍标签", () => {
  const { unmount } = render(<MediaForm initialType="tv_season" />);
  expect(screen.getByLabelText("季编号（特别篇可填 0）")).toBeInTheDocument();
  unmount();

  render(<MediaForm initialType="tv_episode" />);
  expect(screen.getByLabelText("集编号", { exact: true })).toBeInTheDocument();
});

it("电影和单集显示日期和片长，电视节目和季不显示，日期按 YYYY-MM-DD 填写", () => {
  const { unmount } = render(
    <MediaForm
      initialType="movie"
      item={{
        id: "mv-1",
        type: "movie",
        title: "毁灭之日",
        alternate_title: null,
        summary: null,
        cover_url: null,
        release_date: "2026-12-18",
        runtime: 165,
        parent_id: null,
        previous_parent_id: null,
        number: null,
        disc_number: null,
        status: "want_to_watch",
        rating: null,
        genres: [],
        languages: [],
        regions: [],
        actors: [],
        directors: [],
        artists: [],
        lyricists: [],
        composers: [],
        arrangers: [],
        producers: [],
        featured: [],
        authors: [],
        page_count: null,
        publisher: null,
        isbn: null,
        label: null,
      }}
    />,
  );
  const date = screen.getByLabelText("上映日期");
  expect(date).toHaveValue("2026-12-18");
  expect(date).toHaveAttribute("placeholder", "YYYY-MM-DD");
  expect(screen.getByLabelText("片长")).toHaveValue(165);

  unmount();
  render(<MediaForm initialType="movie" />);
  expect(screen.getByLabelText("上映日期")).toBeInTheDocument();
  expect(screen.getByLabelText("片长")).toBeInTheDocument();

  // 切换为电视节目
  fireEvent.change(screen.getByLabelText("类型"), { target: { value: "tv_show" } });
  expect(screen.queryByLabelText("上映日期")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("播出日期")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("片长")).not.toBeInTheDocument();

  // 切换为季
  fireEvent.change(screen.getByLabelText("类型"), { target: { value: "tv_season" } });
  expect(screen.queryByLabelText("上映日期")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("片长")).not.toBeInTheDocument();

  // 切换为单集
  fireEvent.change(screen.getByLabelText("类型"), { target: { value: "tv_episode" } });
  expect(screen.getByLabelText("播出日期")).toBeInTheDocument();
  expect(screen.getByLabelText("片长")).toBeInTheDocument();
});

it("编辑页工具栏将返回与操作按钮固定在标题上方", () => {
  const { container, unmount } = render(<MediaForm initialType="movie" />);
  const toolbar = container.querySelector(".edit-toolbar");
  const nav = container.querySelector(".edit-toolbar-nav");
  const actions = container.querySelector(".edit-toolbar-actions");
  const heading = container.querySelector(".edit-toolbar-heading");
  const back = container.querySelector(".edit-back");
  expect(toolbar).toBeInstanceOf(HTMLElement);
  expect(nav).toBeInstanceOf(HTMLElement);
  expect(actions).toBeInstanceOf(HTMLElement);
  expect(heading).toBeInstanceOf(HTMLElement);
  expect(back).toBeInstanceOf(HTMLElement);
  expect(nav).toContainElement(back as HTMLElement);
  expect(nav).toContainElement(actions as HTMLElement);
  expect(heading).toContainElement(screen.getByRole("heading", { level: 1 }));
  expect(
    (nav as HTMLElement).compareDocumentPosition(heading as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(screen.getByRole("link", { name: "← 电影" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "放弃更改" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "保存" })).toBeInTheDocument();
  unmount();

  // 无父级返回时仍渲染列表返回，操作按钮仍在顶栏内靠右。
  const created = render(<MediaForm initialType="tv_show" />);
  expect(created.container.querySelector(".edit-toolbar-nav .edit-toolbar-actions")).toBeTruthy();
  expect(screen.getByRole("link", { name: "← 电视节目" })).toBeInTheDocument();
});
