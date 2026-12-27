/** What an automation gets, in the order it's said: seconds of the finished video as they are before it runs. */
export type Word = { id: number; text: string; pick: number; source: number; from: number; to: number };
/** The pause between two words, by their numbers. */
export type Gap = { from: number; to: number; after: number; before: number };
/** Each shot of the cut, by the number of its pick. */
export type Shot = { pick: number; source: number; from: number; to: number };
export type Removal = { readonly why?: string };
export type Look = { readonly what: string };
export function automation(run: (cut: { words: Word[]; gaps: Gap[]; shots: Shot[] }, options: any) => (Removal | Look)[] | Promise<(Removal | Look)[]>): unknown;
/** Words, or a pause less the seconds it should `leave`. */
export function remove(what: Word | Word[] | Gap, options?: { leave?: number; why?: string }): Removal;
/** Something `raea check` should say about a moment: a word, a pause, a shot or a second. It changes nothing. */
export function look(at: Word | Gap | Shot | number, what: string): Look;
