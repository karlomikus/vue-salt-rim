<template>
    <div class="cocktail-grid-container">
        <slot />
    </div>
</template>

<style scoped>
.cocktail-grid-container {
    --cocktail-grid-card-width: 250px;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--cocktail-grid-card-width)), 1fr));
    gap: var(--gap-size-5);
    margin-top: 2rem;
}

@media (max-width: 545px) {
    .cocktail-grid-container {
        --cocktail-grid-card-width: 140px;
        gap: var(--gap-size-2);
        margin-top: 1rem;
    }
}
</style>
