/**
 * patchDomForTranslation.ts — import FIRST in main.tsx, before React renders.
 *
 * Why this is needed
 * ------------------
 * Google Translate does not change text in place. It removes each text node
 * React created and inserts a <font> element with the translation instead.
 * React still holds references to the ORIGINAL text nodes. When it later
 * removes or re-orders them (route change, list update, closing a modal), it
 * calls parent.removeChild(node) / parent.insertBefore(node, ref) on a node
 * whose parent is no longer `parent`, and the browser throws:
 *
 *   NotFoundError: Failed to execute 'removeChild' on 'Node':
 *   The node to be removed is not a child of this node.
 *
 * One such error unmounts the whole React tree (white screen).
 * This patch makes those two calls tolerate a node that was moved away,
 * which is the widely used fix (facebook/react#11538). Normal DOM operations
 * are unaffected; only calls that would have thrown are skipped.
 */

/** Marker so the patch is applied only once (e.g. on HMR re-evaluation). */
type PatchedNodePrototype = typeof Node.prototype & { __biTranslatePatched?: boolean };

if (typeof Node === "function" && Node.prototype && !(Node.prototype as PatchedNodePrototype).__biTranslatePatched) {
  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function removeChild<T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) {
      if (import.meta.env.DEV) console.debug("[translate] skipped removeChild of a node moved by translation", child);
      return child;
    }
    return originalRemoveChild.call(this, child) as T;
  };

  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function insertBefore<T extends Node>(this: Node, newNode: T, referenceNode: Node | null): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      if (import.meta.env.DEV) console.debug("[translate] insertBefore reference was moved by translation", referenceNode);
      // Reference node is gone from this parent: append instead of throwing
      return originalInsertBefore.call(this, newNode, null) as T;
    }
    return originalInsertBefore.call(this, newNode, referenceNode) as T;
  };

  Object.defineProperty(Node.prototype, "__biTranslatePatched", { value: true });
}
