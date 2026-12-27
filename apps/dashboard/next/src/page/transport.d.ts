// the dashboard's door to the network (../../transport.js), which the page loads beside this bundle
export const BASE: string
export const LOCAL: boolean
export function workspaceIs(fn: () => string): void
export function onSignedOut(fn: () => void): void
export function api(path: string, init?: { method?: string; body?: string | FormData }): Promise<any>
export function steady(text: string): string
export function fetchUrl(url: string, init?: RequestInit): Promise<Response>
