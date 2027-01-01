export const SITE_NAME = "Khalid's Game Table";
export const HOST = "kmrgametable.com";

export const pageMeta = (title?: string) => [
  { title: title ? `${title} | ${SITE_NAME}` : SITE_NAME },
  { name: "robots", content: "noindex" }, // Players get the link from Khalid. Remove this line to let search engines list the site.
];

/** Where to go after signing in. Only game pages, so a link cannot lead to another site. */
export const safeNext = (value: unknown) => (/^\/games\/\d{1,9}$/.test(String(value)) ? String(value) : null);
