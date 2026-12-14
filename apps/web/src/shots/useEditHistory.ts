// Undo/redo for the screenshot editor. The current edits and both stacks live in one
// reducer, so every change is a single, pure state update.
import { useReducer } from 'react';
import { EMPTY_EDITS, type ImageEdits } from '@shotdocs/shared';
import { sameEdits } from './annotations.ts';

const MAX_UNDO = 200;

type Change = ImageEdits | ((current: ImageEdits) => ImageEdits);

type State = { edits: ImageEdits; past: ImageEdits[]; future: ImageEdits[] };

type Action =
  /** Show a change without making an undo step (e.g. while dragging). */
  | { type: 'preview'; change: Change }
  /** Make a change that one undo reverts. `before` is what undo returns to; by default, the current edits. */
  | { type: 'commit'; change: Change; before?: ImageEdits }
  | { type: 'undo' }
  | { type: 'redo' }
  /** Start over from `edits` with empty stacks (after loading). */
  | { type: 'reset'; edits: ImageEdits };

const apply = (change: Change, current: ImageEdits) => (typeof change === 'function' ? change(current) : change);

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'preview':
      return { ...state, edits: apply(action.change, state.edits) };
    case 'commit': {
      const next = apply(action.change, state.edits);
      const before = action.before ?? state.edits;
      if (sameEdits(before, next)) return { ...state, edits: next };
      return { edits: next, past: [...state.past.slice(-(MAX_UNDO - 1)), before], future: [] };
    }
    case 'undo':
      if (!state.past.length) return state;
      return { edits: state.past[state.past.length - 1], past: state.past.slice(0, -1), future: [state.edits, ...state.future] };
    case 'redo':
      if (!state.future.length) return state;
      return { edits: state.future[0], past: [...state.past, state.edits], future: state.future.slice(1) };
    case 'reset':
      return { edits: action.edits, past: [], future: [] };
  }
}

export function useEditHistory() {
  const [state, dispatch] = useReducer(reducer, { edits: EMPTY_EDITS, past: [], future: [] });
  return {
    edits: state.edits,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    preview: (change: Change) => dispatch({ type: 'preview', change }),
    commit: (change: Change, before?: ImageEdits) => dispatch({ type: 'commit', change, before }),
    undo: () => dispatch({ type: 'undo' }),
    redo: () => dispatch({ type: 'redo' }),
    reset: (edits: ImageEdits) => dispatch({ type: 'reset', edits }),
  };
}
