import { getDoodleById, getDoodlesWithPages } from "@/lib/doodles/registry";
import { getDoodlePageById } from "@/lib/doodles/pages";
import { buildPageSocialMetadata } from "@/lib/seo/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

// Static doodle pages; registry entries with `page` stay reachable after the window ends.
export const revalidate = false;
export const dynamicParams = false;

/** Only doodles that declare page meta (paired with server Content) are built. */
export function generateStaticParams() {
  return getDoodlesWithPages().map((doodle) => ({ id: doodle.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const doodle = getDoodleById(id);
  if (!doodle?.page) return { title: "主题页未找到" };
  return buildPageSocialMetadata(doodle.page.title, doodle.page.description ?? doodle.page.title, `/doodles/${id}`);
}

/** Dedicated doodle story page (Google Doodle–style). Content is server-only. */
export default async function DoodlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doodle = getDoodleById(id);
  const page = getDoodlePageById(id);
  if (!doodle?.page || !page) notFound();

  const { Content } = page;
  const { title, description } = doodle.page;

  return (
    <article className="page-top page-bottom" un-container="~" un-max="w-3xl" un-p="x-4" un-m="x-auto" un-sm="px-6">
      <header un-m="b-8">
        <h1 un-text="3xl fg" un-font="bold" un-tracking="tight">
          {title}
        </h1>
        {description ? (
          <p un-m="t-3" un-text="fg-secondary">
            {description}
          </p>
        ) : null}
      </header>
      <Content />
    </article>
  );
}
