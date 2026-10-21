import { useCallback, useEffect, useMemo, useState } from 'react';
import { queryParams as buildQuerySchema, queryParamsFromSearchParams } from 'vali-valid/queryparams';
import type { RepeatedKeyStrategy } from 'vali-valid/queryparams';
import type { ObjectSchema } from 'vali-valid';
import type { FormErrors, Shape } from './internal/types';

export type { FormErrors } from './internal/types';

/** Serializes a parsed value back to the string form a query string can hold. `undefined`/`null`
 * removes the key entirely; an array writes one entry per item (repeated key); a `Date` becomes
 * its ISO string; everything else is `String(value)`. */
function serializeValue(value: unknown): string[] | undefined {
    if (value === undefined || value === null) return undefined;
    if (Array.isArray(value)) return value.map(serializeScalar);
    return [serializeScalar(value)];
}

function serializeScalar(value: unknown): string {
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'object') {
        throw new Error(`[useQueryParams] cannot serialize a ${Array.isArray(value) ? 'nested array' : 'plain object'} into a query param — query strings only hold scalars (or arrays of scalars).`);
    }
    return String(value);
}

interface ParsedSearch<T> { params: T; errors: FormErrors<T>; isValid: boolean }

function parseSearch<T>(querySchema: ObjectSchema<Shape>, fieldNames: string[], search: string): ParsedSearch<T> {
    const raw = queryParamsFromSearchParams(new URLSearchParams(search));
    // safeParse() throws synchronously for an async-rule schema or a predicate that itself
    // throws (vali-valid's documented "programmer error propagates" convention — see
    // useValiValid.ts's validate()) — deliberately NOT caught here, same convention.
    const result = querySchema.safeParse(raw);
    if (result.success) return { params: result.data as T, errors: {}, isValid: true };
    const flat = result.error.flatten();
    const errors: FormErrors<T> = {};
    for (const name of fieldNames) (errors as Record<string, string[] | null>)[name] = flat[name] ?? null;
    return { params: {} as T, errors, isValid: false };
}

/** Rewrites `search` (`?a=1&b=2`) applying `updates` — a key mapped to `undefined` is removed,
 * otherwise its existing entries are replaced with the given values. Keys not present in
 * `updates` are left exactly as they were, including ones this hook doesn't manage. */
function applyUpdates(search: string, updates: Record<string, string[] | undefined>): string {
    const usp = new URLSearchParams(search);
    for (const [key, values] of Object.entries(updates)) {
        usp.delete(key);
        values?.forEach((v) => usp.append(key, v));
    }
    const qs = usp.toString();
    return qs ? `?${qs}` : '';
}

export interface UseQueryParamsOptions<S extends Shape> {
    /** A plain `vv.object({...})` — this hook wraps `schema.shape` with `queryParams()`
     * internally, so callers never pre-wrap it. Keep the reference stable (module-level or
     * memoized): a new identity every render rebuilds the internal coercion schema and the
     * `setParam`/`setParams`/`reset` callback identities. Note: only `schema.shape` (the field
     * map) survives the rebuild — a `.refine()`/`.superRefine()`/`.strict()` attached directly to
     * this schema object is NOT preserved; put cross-field checks on the individual fields. */
    schema: ObjectSchema<S>;
    /** How to resolve a scalar (non-`array()`) field fed more than one value for the same query
     * key (e.g. `?sort=asc&sort=desc`) — forwarded as-is to the core's `queryParams()`. `'last'`
     * (default) takes the last value; `'first'` takes the first; `'all'` refuses to collapse,
     * passing every value through as an array so the field's own type check rejects the
     * multiplicity explicitly. `array()`-typed fields always receive every value regardless. */
    repeatedKeyStrategy?: RepeatedKeyStrategy;
    /** Use `history.pushState`/`navigate(..., { replace: false })` instead of the replace-by-
     * default behavior. Default: false (replace). */
    push?: boolean;
    /** Router-adapter override: read the current query string from somewhere other than
     * `window.location.search` (e.g. React Router's `useLocation().search`). When provided, this
     * hook does NOT track its own state or listen for `popstate` — it re-derives `params`/`errors`
     * on every render from `getSearch()`, trusting whatever makes the adapter's own state change
     * to also re-render this hook (e.g. React Router re-rendering on navigation). */
    getSearch?: () => string;
    /** Router-adapter override: apply a new query string via the adapter's own navigation (e.g.
     * React Router's `navigate(to, { replace })`) instead of `history.pushState`/`replaceState`.
     * Required for `setParam`/`setParams`/`reset` to work when `getSearch` is provided. */
    navigate?: (search: string, options: { replace: boolean }) => void;
}

export interface UseQueryParamsReturn<T> {
    /** Parsed, typed query params. `{}` whenever the current query string fails validation —
     * check `errors`/`isValid` for diagnostics. */
    params: T;
    /** Per-field error state, same shape convention as `useValiValid`'s `FormErrors<T>`. */
    errors: FormErrors<T>;
    isValid: boolean;
    /** Updates one param. `undefined` removes it from the URL entirely. */
    setParam: <K extends keyof T>(key: K, value: T[K] | undefined) => void;
    /** Updates several params in one navigation/history entry. */
    setParams: (values: Partial<T>) => void;
    /** Removes every param this schema manages from the URL — params it doesn't own are left
     * untouched. */
    reset: () => void;
}

function readWindowSearch(): string {
    return typeof window === 'undefined' ? '' : window.location.search;
}

/** Adapter mode: no internal state — re-derive directly from `getSearch()` every render, so
 * whatever makes the adapter's own state change (e.g. React Router navigating) also updates this
 * hook's result, with no popstate listener of our own needed. */
function useAdapterUrlState<T>(querySchema: ObjectSchema<Shape>, fieldNames: string[], getSearch: () => string) {
    const search = getSearch();
    return useMemo(() => parseSearch<T>(querySchema, fieldNames, search), [querySchema, fieldNames, search]);
}

/** Native mode: tracks the query string ourselves via `useState`, re-syncing on `popstate`
 * (back/forward navigation) since nothing else triggers a re-render in that case. Skips attaching
 * the listener entirely in adapter mode — hooks still run unconditionally, only the effect body
 * is gated, since a router adapter owns its own re-render timing. */
function useNativeUrlState<T>(querySchema: ObjectSchema<Shape>, fieldNames: string[], isAdapterMode: boolean) {
    const [state, setState] = useState(() => parseSearch<T>(querySchema, fieldNames, readWindowSearch()));

    useEffect(() => {
        if (isAdapterMode) return undefined;
        const onPopState = () => setState(parseSearch<T>(querySchema, fieldNames, readWindowSearch()));
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, [isAdapterMode, querySchema, fieldNames]);

    return [state, setState] as const;
}

function makeUpdates(entries: Record<string, unknown>): Record<string, string[] | undefined> {
    const updates: Record<string, string[] | undefined> = {};
    Object.keys(entries).forEach((k) => { updates[k] = serializeValue(entries[k]); });
    return updates;
}

/** Writes query-string updates to the URL — via the router adapter's `navigate()` when provided,
 * else the native History API — and, in native mode, syncs the mirrored `useState`. */
function useUrlWriter<T>(
    querySchema: ObjectSchema<Shape>, fieldNames: string[], push: boolean,
    getSearch: (() => string) | undefined, navigate: ((search: string, options: { replace: boolean }) => void) | undefined,
    setNativeState: (state: ParsedSearch<T>) => void
) {
    const isAdapterMode = getSearch !== undefined;

    return useCallback((updates: Record<string, string[] | undefined>, usePush: boolean = push) => {
        if (isAdapterMode) {
            if (!navigate) throw new Error('[useQueryParams] getSearch was provided without navigate — setParam/setParams/reset cannot write to the URL.');
            navigate(applyUpdates(getSearch!(), updates), { replace: !usePush });
            return;
        }
        const newSearch = applyUpdates(readWindowSearch(), updates);
        const newUrl = `${window.location.pathname}${newSearch}${window.location.hash}`;
        if (usePush) window.history.pushState(null, '', newUrl);
        else window.history.replaceState(null, '', newUrl);
        setNativeState(parseSearch<T>(querySchema, fieldNames, newSearch));
    }, [isAdapterMode, getSearch, navigate, querySchema, fieldNames, push, setNativeState]);
}

/**
 * React hook that keeps a `vali-valid` query-param schema in sync with the browser URL —
 * parses+coerces on read (`vali-valid/queryparams`'s `queryParams()` semantics: implicit
 * string→number/boolean/Date coercion, no `vv.coerce.*` needed) and serializes back to a query
 * string on write. Accepts a plain `vv.object({...})` — this hook wraps it with `queryParams()`
 * internally, so callers never need to pre-wrap their schema.
 *
 * Framework-agnostic by default: uses the native History API (`window.location.search` +
 * `history.pushState`/`replaceState` + a `popstate` listener for back/forward navigation) with
 * no required dependency on any router. Pass `getSearch`/`navigate` to integrate with React
 * Router (or any other router) instead — see `UseQueryParamsOptions`'s doc for the contract.
 *
 * @example
 * const { params, setParam } = useQueryParams({
 *   schema: vv.object({ page: vv.number().int().default(1), q: vv.string().optional() }),
 * });
 * setParam('page', params.page + 1);
 *
 * @example React Router integration
 * const location = useLocation();
 * const navigate = useNavigate();
 * const { params, setParam } = useQueryParams({
 *   schema,
 *   getSearch: () => location.search,
 *   navigate: (search, { replace }) => navigate({ search }, { replace }),
 * });
 */
export function useQueryParams<S extends Shape>({
    schema, repeatedKeyStrategy, push = false, getSearch, navigate,
}: UseQueryParamsOptions<S>): UseQueryParamsReturn<ObjectSchema<S>['_output']> {
    type T = ObjectSchema<S>['_output'];
    const fieldNames = useMemo(() => Object.keys(schema.shape), [schema]);
    const isAdapterMode = getSearch !== undefined;
    const querySchema = useMemo(
        () => buildQuerySchema(schema.shape, { repeatedKeyStrategy }),
        [schema, repeatedKeyStrategy]
    ) as ObjectSchema<Shape>;

    const adapterDerived = useAdapterUrlState<T>(querySchema, fieldNames, getSearch ?? readWindowSearch);
    const [nativeState, setNativeState] = useNativeUrlState<T>(querySchema, fieldNames, isAdapterMode);
    const applyToUrl = useUrlWriter<T>(querySchema, fieldNames, push, getSearch, navigate, setNativeState);

    const setParam = useCallback(<K extends keyof T>(key: K, value: T[K] | undefined) => {
        applyToUrl(makeUpdates({ [String(key)]: value }));
    }, [applyToUrl]);

    const setParams = useCallback((values: Partial<T>) => {
        applyToUrl(makeUpdates(values as Record<string, unknown>));
    }, [applyToUrl]);

    const reset = useCallback(() => {
        const empty: Record<string, undefined> = {};
        fieldNames.forEach((name) => { empty[name] = undefined; });
        applyToUrl(makeUpdates(empty));
    }, [applyToUrl, fieldNames]);

    const { params, errors, isValid } = isAdapterMode ? adapterDerived : nativeState;

    return { params, errors, isValid, setParam, setParams, reset };
}
