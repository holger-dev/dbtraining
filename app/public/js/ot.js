/* Operational Transformation fuer Textdokumente (nach dem bewaehrten ot.js-Verfahren).
 * Eine Operation ist eine Liste aus: Zahl > 0 = Zeichen behalten, Zahl < 0 = Zeichen loeschen,
 * String = einfuegen. Laeuft im Browser (window.OT) und in Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OT = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const isRetain = o => typeof o === 'number' && o > 0;
  const isDelete = o => typeof o === 'number' && o < 0;
  const isInsert = o => typeof o === 'string';

  class TextOp {
    constructor() { this.ops = []; this.baseLength = 0; this.targetLength = 0; }
    retain(n) {
      if (n === 0) return this;
      this.baseLength += n; this.targetLength += n;
      if (isRetain(this.ops[this.ops.length - 1])) this.ops[this.ops.length - 1] += n; else this.ops.push(n);
      return this;
    }
    insert(s) {
      if (s === '') return this;
      this.targetLength += s.length;
      const ops = this.ops, l = ops.length;
      if (isInsert(ops[l - 1])) ops[l - 1] += s;
      else if (isDelete(ops[l - 1])) {
        if (isInsert(ops[l - 2])) ops[l - 2] += s;
        else { ops[l] = ops[l - 1]; ops[l - 1] = s; }
      } else ops.push(s);
      return this;
    }
    delete(n) {
      if (typeof n === 'string') n = n.length;
      if (n === 0) return this;
      if (n > 0) n = -n;
      this.baseLength -= n;
      if (isDelete(this.ops[this.ops.length - 1])) this.ops[this.ops.length - 1] += n; else this.ops.push(n);
      return this;
    }
    isNoop() { return this.ops.length === 0 || (this.ops.length === 1 && isRetain(this.ops[0])); }
    toJSON() { return this.ops; }
    static fromJSON(ops) {
      if (!Array.isArray(ops) || ops.length > 20000) throw new Error('Ungültige Operation');
      const o = new TextOp();
      for (const x of ops) {
        if (isRetain(x) && Number.isInteger(x)) o.retain(x);
        else if (isDelete(x) && Number.isInteger(x)) o.delete(x);
        else if (isInsert(x)) o.insert(x);
        else throw new Error('Ungültige Operation');
      }
      return o;
    }
    apply(str) {
      if (str.length !== this.baseLength) throw new Error('Operation passt nicht zum Text');
      const out = []; let i = 0;
      for (const o of this.ops) {
        if (isRetain(o)) { out.push(str.slice(i, i + o)); i += o; }
        else if (isInsert(o)) out.push(o);
        else i -= o;
      }
      return out.join('');
    }
    // Index einer Stelle nach Anwendung dieser Operation (fuer Cursor)
    transformIndex(index) {
      let newIndex = index, i = 0;
      for (const o of this.ops) {
        if (isRetain(o)) i += o;
        else if (isInsert(o)) newIndex += o.length;
        else { newIndex -= Math.min(index - i, -o); i -= o; }
        if (i > index) break;
      }
      return newIndex;
    }
    static compose(a, b) {
      if (a.targetLength !== b.baseLength) throw new Error('compose: Längen passen nicht');
      const r = new TextOp(), ops1 = a.ops.slice(), ops2 = b.ops.slice();
      let i1 = 0, i2 = 0, o1 = ops1[i1++], o2 = ops2[i2++];
      for (;;) {
        if (o1 === undefined && o2 === undefined) break;
        if (isDelete(o1)) { r.delete(o1); o1 = ops1[i1++]; continue; }
        if (isInsert(o2)) { r.insert(o2); o2 = ops2[i2++]; continue; }
        if (o1 === undefined || o2 === undefined) throw new Error('compose: unvollständig');
        if (isRetain(o1) && isRetain(o2)) {
          if (o1 > o2) { r.retain(o2); o1 -= o2; o2 = ops2[i2++]; }
          else if (o1 === o2) { r.retain(o1); o1 = ops1[i1++]; o2 = ops2[i2++]; }
          else { r.retain(o1); o2 -= o1; o1 = ops1[i1++]; }
        } else if (isInsert(o1) && isDelete(o2)) {
          if (o1.length > -o2) { o1 = o1.slice(-o2); o2 = ops2[i2++]; }
          else if (o1.length === -o2) { o1 = ops1[i1++]; o2 = ops2[i2++]; }
          else { o2 += o1.length; o1 = ops1[i1++]; }
        } else if (isInsert(o1) && isRetain(o2)) {
          if (o1.length > o2) { r.insert(o1.slice(0, o2)); o1 = o1.slice(o2); o2 = ops2[i2++]; }
          else if (o1.length === o2) { r.insert(o1); o1 = ops1[i1++]; o2 = ops2[i2++]; }
          else { r.insert(o1); o2 -= o1.length; o1 = ops1[i1++]; }
        } else if (isRetain(o1) && isDelete(o2)) {
          if (o1 > -o2) { r.delete(o2); o1 += o2; o2 = ops2[i2++]; }
          else if (o1 === -o2) { r.delete(o2); o1 = ops1[i1++]; o2 = ops2[i2++]; }
          else { r.delete(o1); o2 += o1; o1 = ops1[i1++]; }
        } else throw new Error('compose: unerwarteter Fall');
      }
      return r;
    }
    // a und b wurden auf denselben Text angewendet. Liefert [a', b'] mit b'(a(x)) = a'(b(x)).
    static transform(a, b) {
      if (a.baseLength !== b.baseLength) throw new Error('transform: Längen passen nicht');
      const ap = new TextOp(), bp = new TextOp(), ops1 = a.ops.slice(), ops2 = b.ops.slice();
      let i1 = 0, i2 = 0, o1 = ops1[i1++], o2 = ops2[i2++];
      for (;;) {
        if (o1 === undefined && o2 === undefined) break;
        if (isInsert(o1)) { ap.insert(o1); bp.retain(o1.length); o1 = ops1[i1++]; continue; }
        if (isInsert(o2)) { ap.retain(o2.length); bp.insert(o2); o2 = ops2[i2++]; continue; }
        if (o1 === undefined || o2 === undefined) throw new Error('transform: unvollständig');
        let m;
        if (isRetain(o1) && isRetain(o2)) {
          if (o1 > o2) { m = o2; o1 -= o2; o2 = ops2[i2++]; }
          else if (o1 === o2) { m = o2; o1 = ops1[i1++]; o2 = ops2[i2++]; }
          else { m = o1; o2 -= o1; o1 = ops1[i1++]; }
          ap.retain(m); bp.retain(m);
        } else if (isDelete(o1) && isDelete(o2)) {
          if (-o1 > -o2) { o1 -= o2; o2 = ops2[i2++]; }
          else if (o1 === o2) { o1 = ops1[i1++]; o2 = ops2[i2++]; }
          else { o2 -= o1; o1 = ops1[i1++]; }
        } else if (isDelete(o1) && isRetain(o2)) {
          if (-o1 > o2) { m = o2; o1 += o2; o2 = ops2[i2++]; }
          else if (-o1 === o2) { m = o2; o1 = ops1[i1++]; o2 = ops2[i2++]; }
          else { m = -o1; o2 += o1; o1 = ops1[i1++]; }
          ap.delete(m);
        } else if (isRetain(o1) && isDelete(o2)) {
          if (o1 > -o2) { m = -o2; o1 += o2; o2 = ops2[i2++]; }
          else if (o1 === -o2) { m = o1; o1 = ops1[i1++]; o2 = ops2[i2++]; }
          else { m = o1; o2 += o1; o1 = ops1[i1++]; }
          bp.delete(m);
        } else throw new Error('transform: unerwarteter Fall');
      }
      return [ap, bp];
    }
  }
  return { TextOp };
}));
