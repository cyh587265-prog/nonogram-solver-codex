const fs = require('node:fs');
const path = require('node:path');

// A state is a prefix of the shortest legal word. A gap state can consume
// extra blanks. The last filled state and the trailing gap both accept.
function automaton(clue, length) {
  const bits = [0];
  for (const run of clue) {
    for (let k = 0; k < run; k++) bits.push(1);
    bits.push(0);
  }
  const layers = [];
  for (let t = 0; t <= length; t++) {
    const first = Math.max(0, bits.length - 2 - (length - t));
    const last = Math.min(t, bits.length - 1);
    layers.push({first, size: last - first + 1});
  }
  return {bits, layers};
}

// Every edge belongs to an outgoing vertex bucket, an incoming vertex
// bucket, and a square-pattern bucket. Paired buckets require one another
// to be nonempty. Deleting the last witness wakes the opposite bucket.
function solve(w, h, clues) {
  const squares = (w - 1) * (h - 1);
  const squareBase = 2;
  const bucket = (s, pattern, vertical) => squareBase + 32*s + 2*pattern + vertical;
  let groups = squareBase + 32*squares;
  const strips = [];
  let capacity = 0;
  for (let dir = 0; dir < 2; dir++) {
    const len = dir ? h : w, count = dir ? w : h;
    const machines = Array.from({length: count}, (_, i) => automaton(clues[(dir ? h : 0)+i], len));
    for (let i = 1; i < count; i++) {
      const a = machines[i-1], b = machines[i], bases = [];
      for (let t = 0; t <= len; t++) {
        bases.push(groups);
        const states = a.layers[t].size * b.layers[t].size;
        groups += 2*states;
        if (t < len) capacity += 4*states;
      }
      strips.push({dir, len, i, a, b, bases});
    }
  }
  const heads = new Int32Array(groups), counts = new Int32Array(groups);
  const member = new Int32Array(capacity*3), next = new Int32Array(capacity*3);
  let edges = 0;
  function add(g1,g2,g3) {
    let slot = 3*edges++;
    for (const g of [g1,g2,g3]) {
      member[slot] = g;
      next[slot] = heads[g];
      heads[g] = ++slot;
      counts[g]++;
    }
  }
  for (const strip of strips) {
    const {dir,len,i,a,b,bases}=strip;
    strip.start=edges;
    for (let t = 0; t < len; t++) {
      const A = a.layers[t], B = b.layers[t], C = a.layers[t+1], D = b.layers[t+1];
      const s = dir ? (t-1)*(w-1)+i-1 : (i-1)*(w-1)+t-1;
      for (let u = A.first; u < A.first+A.size; u++) {
        for (let v = B.first; v < B.first+B.size; v++) {
          const from = bases[t] + 2*((u-A.first)*B.size + v-B.first);
          for (let x = Math.max(C.first,u+a.bits[u]); x <= Math.min(u+1,C.first+C.size-1); x++) {
            for (let y = Math.max(D.first,v+b.bits[v]); y <= Math.min(v+1,D.first+D.size-1); y++) {
              const to = bases[t+1] + 2*((x-C.first)*D.size + y-D.first);
              const p = a.bits[u]*8 + b.bits[y] + (dir ? a.bits[x]*4+b.bits[v]*2 : b.bits[v]*4+a.bits[x]*2);
              add(t ? from : 0, t+1 < len ? to+1 : 0, t ? bucket(s,p,dir) : 0);
            }
          }
        }
      }
    }
  }
  const dead = new Uint8Array(edges), trail = new Int32Array(edges);
  const masks = new Uint16Array(squares).fill(65535);
  let top = 0, read = 0, work = 0, empty = 0;
  function erase(g) {
    for (let ptr = heads[g]; ptr; ptr = next[ptr-1]) {
      const e = Math.floor((ptr-1)/3);
      if (!dead[e]) {dead[e] = 1; trail[top++] = e;}
    }
  }
  function lost(g) {
    if (g < 2) return;
    if (g < squareBase+32*squares && counts[g^1]) {
      const s = (g-2) >> 5, bit = 1 << (((g-2)>>1)&15);
      masks[s] &= ~bit;
      if (!masks[s]) empty++;
    }
    erase(g^1);
  }
  for (let g = 2; g < groups; g++) {
    if (!counts[g]) {
      if (g < squareBase+32*squares) masks[(g-2)>>5] &= ~(1<<(((g-2)>>1)&15));
      erase(g^1);
    }
  }
  function propagate() {
    work += top-read;
    while (read < top) {
      const start = 3*trail[read++];
      for (let j=start; j<start+3; j++) {
        const g=member[j];
        if (--counts[g] === 0) lost(g);
      }
      work++;
    }
  }
  function undo(mark) {
    while (top > mark) {
      const e = trail[--top]; dead[e]=0;
      for (let j=3*e;j<3*e+3;j++) {
        const g=member[j];
        if (counts[g]++ === 0 && g>=2 && g<squareBase+32*squares && counts[g^1]) {
          const s=(g-2)>>5;
          if (!masks[s]) empty--;
          masks[s] |= 1<<(((g-2)>>1)&15);
        }
      }
    }
    read=top;
  }
  const pop = new Uint8Array(65536);
  for(let i=1;i<pop.length;i++) pop[i]=pop[i>>1]+(i&1);
  propagate();
  // Count surviving paths in both directions of each strip. Multiplying
  // horizontal and vertical support ratios guides high-confidence decisions.
  const forward = new Float64Array(groups), backward = new Float64Array(groups);
  const support = new Float64Array(squares*32);
  const message = new Float64Array(squares*32).fill(1);
  const aligned=new Uint8Array(squares);
  for(let y=0;y<h-1;y+=2) for(let x=0;x<w-1;x+=2) aligned[y*(w-1)+x]=1;
  const active = [];
  const tileStrips=[];
  for(const [index,strip] of strips.entries()) {
    if(!(strip.i%2)) continue;
    strip.offset=active.length;
    for(let e=strip.start;e<(strips[index+1]?.start ?? edges);e++) if(!dead[e]) active.push(e);
    strip.end=active.length;
    tileStrips.push(strip);
  }
  const paths=Int32Array.from(active);
  const factors=new Int32Array(paths.length).fill(-1);
  for(let k=0;k<paths.length;k++){
    const g=member[3*paths[k]+2]-2;
    if(g>=0 && aligned[g>>5]) factors[k]=g;
  }
  function beliefs(rounds) {
    for(let turn=0;turn<rounds;turn++) {
      forward.fill(0); backward.fill(0); support.fill(0);
      forward[0]=1; backward[0]=1;
      for(const strip of tileStrips) {
        for(let k=strip.offset;k<strip.end;k++) {
          const e=paths[k]; if(dead[e]) continue;
          const j=3*e, src=member[j], dst=member[j+1], g=factors[k];
          const weight=g<0 ? 1 : message[g^1];
          if(dst) forward[dst^1]+=forward[src]*weight;
        }
        for(let k=strip.end-1;k>=strip.offset;k--) {
          const e=paths[k]; if(dead[e]) continue;
          const j=3*e, src=member[j], dst=member[j+1], g=factors[k];
          const tail=backward[dst];
          if(src) backward[src^1]+=tail*(g<0 ? 1 : message[g^1]);
          if(g>=0) support[g]+=forward[src]*tail;
        }
      }
      for(let s=0;s<squares;s++) if(aligned[s]) for(let d=0;d<2;d++) {
        const base=32*s+d;
        let max=1e-280;
        for(let p=0;p<16;p++) max=Math.max(max,support[base+2*p]);
        for(let p=0;p<16;p++) {
          const g=base+2*p;
          message[g]=Math.sqrt(message[g]*Math.max(1e-7,support[g]/max));
        }
      }
    }
  }
  const rootWork=work;
  function search(depth=0) {
    if(empty || work-rootWork > 12000000) return false;
    if(depth===0) beliefs(20);
    else if(depth%12===0) beliefs(2);
    let choice=-1, best=Infinity, preferred=0;
    for(let s=0;s<squares;s++) {
      const m=masks[s], n=pop[m];
      if(!n) return false;
      if(n===1) continue;
      let sum=0, max=0, pick=0;
      for(let bits=m;bits;bits &= bits-1) {
        const p=31-Math.clz32(bits & -bits), g=bucket(s,p,0);
        const weight=aligned[s] ? message[g-2]*message[g-1] : counts[g]*counts[g+1];
        sum+=weight;
        if(weight>max){max=weight; pick=p;}
      }
      const cost=(aligned[s]?0:1)+1-max/sum+0.00000001*n;
      if(cost<best){best=cost;choice=s;preferred=pick;}
    }
    if(choice<0) return true;
    const mark=top, m=masks[choice];
    for(let bits=m & ~(1<<preferred);bits;bits &= bits-1)
      erase(bucket(choice,31-Math.clz32(bits & -bits),0));
    propagate();
    if(search(depth+1)) return true;
    undo(mark);
    if(work-rootWork>12000000) return false;
    erase(bucket(choice,preferred,0));
    propagate();
    if(search(depth+1)) return true;
    undo(mark);
    return false;
  }
  const ok=search(), rows=[];
  for(let y=0;y<h;y++) {
    let row='';
    for(let x=0;x<w;x++){
      const s=Math.min(y,h-2)*(w-1)+Math.min(x,w-2);
      const pattern=31-Math.clz32(masks[s]);
      row+=ok && (pattern & (8 >> ((x===w-1?2:0)+(y===h-1?1:0)))) ? '#' : '.';
    }
    rows.push(row);
  }
  return rows.join('\n')+'\n';
}
const input=process.env.MAKEFUN_INPUT_DIR ?? '/input', output=process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for(const id of fs.readdirSync(input).sort()) {
  const [size,...clues]=fs.readFileSync(path.join(input,id,'puzzle.txt'),'utf8').trim().split(/\r?\n/).map(line=>line.split(/\s+/).map(Number).filter(Boolean));
  const grid=solve(size[0],size[1],clues);
  fs.mkdirSync(path.join(output,id),{recursive:true});
  fs.writeFileSync(path.join(output,id,'solution.txt'),grid);
}
