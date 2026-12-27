import { onScopeDispose, shallowReactive } from "vue";
import { barBus } from "@/composables/eventBus";
import AppState from "@/AppState";

// AppState reads the selected user and bar from the current login's storage.
export function useAppState(): AppState {
    return new AppState();
}

// Navigation stays mounted while the active bar is being edited.
export function useNavigationState() {
    const state = shallowReactive(useAppState());
    const stop = barBus.on((event, bar) => {
        if (event === "barUpdated") state.bar = bar as AppState["bar"];
    });
    onScopeDispose(stop);
    return state;
}
