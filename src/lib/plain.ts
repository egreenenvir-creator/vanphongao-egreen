/** Bỏ dấu tiếng Việt để gõ không dấu vẫn tìm được */
export function plain(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replaceAll("đ", "d");
}
