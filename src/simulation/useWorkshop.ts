import { computed, ref, shallowRef } from "vue";
import type { components } from "@/api/api";
import api from "@/api/BarAssistantClient";
import { useAppState } from "@/composables/useAppState";
import type { Dose, Formula, Glass, Material, Method, Step, Tool } from "./core/recipe";
import type { GlassId, ToolId } from "./rendering/types";
import type { Vessel } from "./core/engine";

export type Mode = "guide" | "challenge" | "free";
export interface Mix {
    parts: Dose[];
    glass: GlassId;
    method: Method | null;
    water: number;
    tools: ToolId[];
    instructions: string;
    garnish: string;
    name: string;
    vessel?: Vessel;
    steps?: Step[];
}

export interface Workspace {
    materials: Material[];
    stock: Map<number, Material>;
    glasses: Glass[];
    tools: Tool[];
    methods: Method[];
    categories: components["schemas"]["PriceCategory"][];
}

interface Transfer {
    owner: string;
    mix: Mix;
    parent: Formula | null;
}

let shared: Transfer | undefined;

export function useWorkshop() {
    const state = useAppState();
    const owner = state.user.id + "/" + state.bar.id;
    const workspace = shallowRef<Workspace>();
    const loading = ref(true);
    const error = ref("");
    const price = ref<number | null>(null);
    const currency = computed(() => workspace.value?.categories.find((c) => c.id === price.value)?.currency);
    const write = state.isAdmin() || state.isGeneral();
    const handoff = (mix: Mix, parent: Formula | null) => {
        shared = { owner, mix, parent };
    };
    const pickup = () => (shared?.owner === owner ? shared : undefined);

    async function load() {
        loading.value = true;
        error.value = "";
        try {
            const [materials, glasses, tools, methods, categories] = await Promise.all([
                api.getAllIngredients({ include: "prices,tasteDescriptors,substitutes" }),
                api.getGlasses(),
                api.getUtensils(),
                api.getCocktailMethods(),
                api.getPriceCategories(),
            ]);
            workspace.value = {
                materials,
                stock: new Map(materials.map((m) => [m.id, m])),
                glasses: glasses!.data,
                tools: tools!.data,
                methods: methods!.data,
                categories: categories!.data,
            };
            price.value = categories?.data[0]?.id ?? null;
        } catch (e) {
            error.value = (e as Error).message;
        } finally {
            loading.value = false;
        }
    }

    return { workspace, loading, error, load, price, currency, write, handoff, pickup };
}

export async function recipeById(id: string) {
    return (await api.getCocktail(id))!.data;
}
