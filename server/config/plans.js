export const PLAN_LIMITS = {
    free: {
        analysesPerDay: 5,
        trackedKeywords: 10,
        bulkImport: 10,
    },
    pro: {
        analysesPerDay: 500,
        trackedKeywords: 500,
        bulkImport: 100,
    },
};

export function limitsFor(user) {
    return PLAN_LIMITS[user?.plan] || PLAN_LIMITS.free;
}
