import { onBeforeUnmount } from "vue";
import qs from "qs";

// RouterLink can supply flattened filter[name] keys, whereas the router decodes
// deep links to nested objects. The encoded URL is consistent in both cases.
export function catalogQuery(fullPath: string) {
    const [path = ""] = fullPath.split("#", 1);
    return qs.parse(path.split("?").slice(1).join("?"));
}

export function filterEnabled(raw: unknown) {
    return raw === "true" || raw === "1";
}

export function useCatalogQuery(submit: () => void) {
    let timer: number | undefined;
    function cancelSearch() {
        clearTimeout(timer);
    }

    function submitSearch(event?: KeyboardEvent) {
        if (event?.isComposing) return;
        cancelSearch();
        submit();
    }

    function debounceSearch(event: Event) {
        cancelSearch();
        if ((event as InputEvent).isComposing) return;
        timer = window.setTimeout(submitSearch, 300);
    }

    onBeforeUnmount(cancelSearch);
    return { submitSearch, debounceSearch, cancelSearch };
}
