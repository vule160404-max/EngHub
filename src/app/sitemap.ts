import type { MetadataRoute } from "next";
import { getPublishedCatalogSafe } from "@/lib/catalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.APP_ORIGIN || "https://eng-hub-khaki.vercel.app")
    .trim()
    .replace(/\/+$/, "");

  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/ielts`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/login`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/pricing`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/legal`, lastModified: now, changeFrequency: "monthly", priority: 0.4 },
  ];

  try {
    const catalog = await getPublishedCatalogSafe();
    const examRoutes: MetadataRoute.Sitemap = catalog.exams.map((exam) => ({
      url: `${baseUrl}/doc/${encodeURIComponent(exam.slug)}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    }));
    return [...staticRoutes, ...examRoutes];
  } catch {
    return staticRoutes;
  }
}
