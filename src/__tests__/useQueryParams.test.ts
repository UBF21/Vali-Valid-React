import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useQueryParams } from '../useQueryParams';
import { vv } from 'vali-valid';

function setUrl(search: string) {
    window.history.replaceState(null, '', `/page${search}`);
}

const searchSchema = vv.object({
    page: vv.number().int().default(1),
    q: vv.string().optional(),
    tags: vv.array(vv.string()).optional(),
    active: vv.boolean().optional(),
});

describe('useQueryParams', () => {
    beforeEach(() => setUrl(''));
    afterEach(() => setUrl(''));

    describe('reading from the URL', () => {
        it('parses the current query string on mount, with implicit coercion', () => {
            setUrl('?page=3&q=hello&active=true');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            expect(result.current.params).toEqual({ page: 3, q: 'hello', active: true });
            expect(result.current.isValid).toBe(true);
        });

        it('applies default() for a missing param', () => {
            setUrl('?q=hello');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            expect(result.current.params.page).toBe(1);
        });

        it('a repeated key becomes an array for an array()-typed field', () => {
            setUrl('?tags=a&tags=b&tags=c');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            expect(result.current.params.tags).toEqual(['a', 'b', 'c']);
        });

        it('an invalid value reports errors and falls back to an empty params object', () => {
            setUrl('?page=not-a-number');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            expect(result.current.isValid).toBe(false);
            expect(Array.isArray(result.current.errors.page)).toBe(true);
            expect(result.current.params).toEqual({});
        });

        it('repeatedKeyStrategy defaults to "last" for a scalar field fed a repeated key', () => {
            setUrl('?q=first&q=second');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            expect(result.current.params.q).toBe('second');
        });

        it('repeatedKeyStrategy "first" takes the first value for a scalar field', () => {
            setUrl('?q=first&q=second');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema, repeatedKeyStrategy: 'first' }));
            expect(result.current.params.q).toBe('first');
        });

        it('repeatedKeyStrategy "all" refuses to collapse, failing a scalar field fed a repeated key', () => {
            setUrl('?q=first&q=second');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema, repeatedKeyStrategy: 'all' }));
            expect(result.current.isValid).toBe(false);
        });

        it('with no query string at all, uses schema defaults/optionals', () => {
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            expect(result.current.params.page).toBe(1);
            expect(result.current.isValid).toBe(true);
        });
    });

    describe('writing — setParam/setParams', () => {
        it('setParam updates the URL (replaceState by default) and re-parses', () => {
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            act(() => { result.current.setParam('page', 5); });
            expect(result.current.params.page).toBe(5);
            expect(window.location.search).toContain('page=5');
        });

        it('setParam with undefined removes the param from the URL', () => {
            setUrl('?q=hello');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            act(() => { result.current.setParam('q', undefined); });
            expect(window.location.search).not.toContain('q=');
            expect(result.current.params.q).toBeUndefined();
        });

        it('setParam with an array value writes multiple entries for the same key', () => {
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            act(() => { result.current.setParam('tags', ['x', 'y']); });
            expect(result.current.params.tags).toEqual(['x', 'y']);
            const usp = new URLSearchParams(window.location.search);
            expect(usp.getAll('tags')).toEqual(['x', 'y']);
        });

        it('setParams updates several keys atomically (one history entry, not several)', () => {
            const pushSpy = vi.spyOn(window.history, 'replaceState');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            act(() => { result.current.setParams({ page: 2, q: 'batch' }); });
            expect(result.current.params).toMatchObject({ page: 2, q: 'batch' });
            expect(pushSpy).toHaveBeenCalledTimes(1);
            pushSpy.mockRestore();
        });

        it('setParam with push: true uses pushState instead of replaceState', () => {
            const pushSpy = vi.spyOn(window.history, 'pushState');
            const replaceSpy = vi.spyOn(window.history, 'replaceState');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema, push: true }));
            act(() => { result.current.setParam('page', 9); });
            expect(pushSpy).toHaveBeenCalledTimes(1);
            expect(replaceSpy).not.toHaveBeenCalled();
            pushSpy.mockRestore();
            replaceSpy.mockRestore();
        });

        it('setParam does not clobber query params this hook does not own', () => {
            setUrl('?foreign=keep-me');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            act(() => { result.current.setParam('page', 7); });
            expect(window.location.search).toContain('foreign=keep-me');
        });
    });

    describe('reset()', () => {
        it('clears every schema-owned param but leaves unrelated ones untouched', () => {
            setUrl('?page=5&q=hello&foreign=keep-me');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            act(() => { result.current.reset(); });
            expect(window.location.search).toContain('foreign=keep-me');
            expect(window.location.search).not.toContain('q=');
            expect(result.current.params.page).toBe(1); // default() re-applies once 'page' is absent
        });
    });

    describe('popstate (back/forward navigation)', () => {
        it('re-parses when the browser fires a popstate event (e.g. clicking Back)', () => {
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            expect(result.current.params.page).toBe(1);
            act(() => {
                setUrl('?page=42');
                window.dispatchEvent(new PopStateEvent('popstate'));
            });
            expect(result.current.params.page).toBe(42);
        });

        it('removes the popstate listener on unmount', () => {
            const removeSpy = vi.spyOn(window, 'removeEventListener');
            const { unmount } = renderHook(() => useQueryParams({ schema: searchSchema }));
            unmount();
            expect(removeSpy).toHaveBeenCalledWith('popstate', expect.any(Function));
            removeSpy.mockRestore();
        });
    });

    describe('router-adapter overrides (getSearch/navigate) — e.g. React Router integration', () => {
        it('reads via getSearch() instead of window.location.search when provided', () => {
            setUrl('?page=1'); // real URL says 1 — the override should win
            const getSearch = vi.fn(() => '?page=99');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema, getSearch }));
            expect(result.current.params.page).toBe(99);
            expect(getSearch).toHaveBeenCalled();
        });

        it('writes via navigate() instead of history.pushState/replaceState when provided', () => {
            const getSearch = vi.fn(() => window.location.search);
            const navigate = vi.fn();
            const replaceSpy = vi.spyOn(window.history, 'replaceState');
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema, getSearch, navigate }));
            act(() => { result.current.setParam('page', 3); });
            expect(navigate).toHaveBeenCalledWith(expect.stringContaining('page=3'), { replace: true });
            expect(replaceSpy).not.toHaveBeenCalled();
            replaceSpy.mockRestore();
        });

        it('navigate() respects push:true as { replace: false }', () => {
            const getSearch = vi.fn(() => window.location.search);
            const navigate = vi.fn();
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema, getSearch, navigate, push: true }));
            act(() => { result.current.setParam('page', 3); });
            expect(navigate).toHaveBeenCalledWith(expect.any(String), { replace: false });
        });

        it('does NOT attach a popstate listener when a router adapter supplies the search (the adapter owns re-render timing)', () => {
            const addSpy = vi.spyOn(window, 'addEventListener');
            renderHook(() => useQueryParams({ schema: searchSchema, getSearch: () => '', navigate: vi.fn() }));
            expect(addSpy).not.toHaveBeenCalledWith('popstate', expect.any(Function));
            addSpy.mockRestore();
        });
    });

    describe('regression: schema identity changes across renders', () => {
        it('re-derives fieldNames (errors/reset) from the new schema, not a stale field list', () => {
            setUrl('?page=5&extra=x');
            const wideSchema: typeof searchSchema = vv.object({ page: vv.number().int().default(1), extra: vv.string().optional() }) as unknown as typeof searchSchema;
            const { result, rerender } = renderHook(
                ({ schema }) => useQueryParams({ schema }),
                { initialProps: { schema: wideSchema } }
            );
            expect(result.current.params).toEqual({ page: 5, extra: 'x' });

            rerender({ schema: searchSchema });
            // searchSchema has no 'extra' field — 'extra' is now a foreign param reset() must not touch
            act(() => { result.current.reset(); });
            expect(window.location.search).toContain('extra=x');
            expect(window.location.search).not.toContain('page=');
        });
    });

    describe('regression: review-driven fixes', () => {
        it('setParam throws instead of silently writing "[object Object]" for a non-scalar value', () => {
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema }));
            expect(() => act(() => { result.current.setParam('q', { nope: true } as unknown as string); })).toThrow(/cannot serialize/);
        });

        it('setParam throws when getSearch is provided without navigate, instead of silently no-op-ing', () => {
            const { result } = renderHook(() => useQueryParams({ schema: searchSchema, getSearch: () => '' }));
            expect(() => act(() => { result.current.setParam('page', 5); })).toThrow(/navigate/);
        });
    });
});
