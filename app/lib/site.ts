export const SITE_NAME = "Khalid's Game Table";

export const pageMeta = (title?: string) => [
  { title: title ? `${title} | ${SITE_NAME}` : SITE_NAME },
  { name: "robots", content: "noindex" }, // Remove at launch.
];
