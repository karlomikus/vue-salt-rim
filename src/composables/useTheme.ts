const metaThemeColor: Record<string, string> = { classic: "#271912", dark: "#282238", light: "#564678" };
export function useTheme(theme: string) {
    document.body.classList.toggle("dark-theme", theme === "dark" || theme === "classic");
    document.body.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", metaThemeColor[theme]);
}
