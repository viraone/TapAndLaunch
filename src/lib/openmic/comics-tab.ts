/** The Comics tab (Intake & Contacts sheet) is for the three show admins. The app's Comics tab entry carries show_if "openmic-comics-tab". */
export const COMICS_TAB_FLAG = "openmic-comics-tab";
export const COMICS_TAB_EMAILS = ["vxayananh@gmail.com", "dinodadcomedy@gmail.com", "nickrcody@gmail.com"];
export function showsComicsTab(email: string | null | undefined): boolean {
  return !!email && COMICS_TAB_EMAILS.includes(email.trim().toLowerCase());
}
