// Not a test file — a shared fixture for the "ghost project" stress suite
// (../ghost-project.test.ts). Excluded from coverage accounting (vitest.config.ts) since it's
// test fixture data, not library source.
import { vv } from 'vali-valid';

/** A realistic, sizeable "Employee Onboarding" form schema: 13 fields spanning every common
 * primitive/container kind, two independent `.when()` cross-field dependencies, and one async
 * uniqueness check — deliberately broad, to exercise every `useValiValid` capability at once. */
export function makeGhostSchema(takenEmails: Set<string> = new Set(['taken@company.com'])) {
    return vv.object({
        fullName: vv.string().required().minLength(2).maxLength(100),
        email: vv.string().required().email().refine(async (v) => {
            await new Promise((r) => setTimeout(r, 5));
            return !takenEmails.has(v);
        }, 'Email already registered'),
        age: vv.number().int().greaterThanOrEqual(18).lessThanOrEqual(99),
        country: vv.string().required(),
        state: vv.string().when('country', { is: 'US', then: vv.string().required() }),
        department: vv.enum(['engineering', 'sales', 'support', 'hr'] as const),
        manager: vv.string().when('department', { is: 'engineering', then: vv.string().required() }),
        startDate: vv.date(),
        salary: vv.number().positive(),
        isRemote: vv.boolean(),
        skills: vv.array(vv.string()).arrayMinLength(1).arrayMaxLength(20),
        emergencyContacts: vv.record(vv.string(), vv.string()),
        notes: vv.string().optional(),
    });
}

export function makeGhostInitial(overrides: Partial<Record<string, unknown>> = {}) {
    return {
        fullName: 'Jane Doe',
        email: 'jane@company.com',
        age: 30,
        country: 'AR',
        state: '',
        department: 'sales' as const,
        manager: '',
        startDate: new Date('2026-01-01'),
        salary: 50_000,
        isRemote: true,
        skills: ['communication'],
        emergencyContacts: { mom: '555-1234' },
        notes: '',
        ...overrides,
    };
}
