// The site's interface is English only. This module keeps the small useT()/useLang() API
// so every screen can stay as it is; the language people chat in is a matching preference (see Chat.tsx).
export const useLang = () => "en";
export const useT = () => (text: string) => text;
