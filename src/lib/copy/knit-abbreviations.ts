/**
 * The abbreviations knitting patterns use, explained in the household's language — a
 * pattern is read in its own language and never translated, so this is where a Danish
 * knitter learns what an English pattern's "ssk" asks for.
 *
 * Two glossaries, because the two languages spell some abbreviations alike and mean
 * different things by them ("sm" is "sammen" in Danish and "slip marker" in English):
 * `glossaryFor` (`src/lib/knit-glossary.ts`) decides which one a pattern is written in.
 * The keys are the abbreviations as patterns print them, lower-case.
 */
export const KNIT_ABBREVIATIONS = {
  danish: {
    r: { EN: "knit", DA: "ret" },
    vr: { EN: "purl", DA: "vrang" },
    m: { EN: "stitch(es)", DA: "maske(r)" },
    p: { EN: "row (or needle)", DA: "pind" },
    omg: { EN: "round", DA: "omgang" },
    sm: { EN: "together", DA: "sammen" },
    "r sm": { EN: "knit together", DA: "strik ret sammen" },
    "vr sm": { EN: "purl together", DA: "strik vrang sammen" },
    ssk: {
      EN: "slip, slip, knit: two stitches knitted together leaning left",
      DA: "løft 2 m løs af som til ret, strik dem drejet ret sammen",
    },
    omsl: { EN: "yarn over", DA: "omslag" },
    udt: { EN: "increase", DA: "udtagning" },
    indt: { EN: "decrease", DA: "indtagning" },
    mrk: { EN: "marker", DA: "mærke/markør" },
    dr: { EN: "through the back loop (twisted)", DA: "drejet" },
    "dr r": { EN: "knit through the back loop", DA: "drejet ret" },
    "dr vr": { EN: "purl through the back loop", DA: "drejet vrang" },
    rs: { EN: "right side", DA: "retsiden" },
    vrs: { EN: "wrong side", DA: "vrangsiden" },
    gl: { EN: "stockinette", DA: "glatstrik" },
    ca: { EN: "about", DA: "cirka" },
    gent: { EN: "repeat", DA: "gentag" },
    "løs af": { EN: "slip the stitch without knitting it", DA: "løft masken over uden at strikke den" },
  },
  english: {
    k: { EN: "knit", DA: "ret" },
    p: { EN: "purl", DA: "vrang" },
    st: { EN: "stitch", DA: "maske" },
    sts: { EN: "stitches", DA: "masker" },
    rnd: { EN: "round", DA: "omgang" },
    rnds: { EN: "rounds", DA: "omgange" },
    k2tog: { EN: "knit 2 together", DA: "strik 2 ret sammen" },
    p2tog: { EN: "purl 2 together", DA: "strik 2 vrang sammen" },
    ssk: {
      EN: "slip, slip, knit: two stitches knitted together leaning left",
      DA: "løft 2 m løs af som til ret, strik dem drejet ret sammen",
    },
    yo: { EN: "yarn over", DA: "omslag" },
    m1: { EN: "make one: a new stitch from the strand between", DA: "tag 1 m ud i tråden mellem maskerne" },
    m1l: { EN: "make one left", DA: "venstrehældende udtagning i tråden mellem maskerne" },
    m1r: { EN: "make one right", DA: "højrehældende udtagning i tråden mellem maskerne" },
    pm: { EN: "place marker", DA: "sæt et mærke" },
    sm: { EN: "slip marker", DA: "flyt mærket" },
    sl: { EN: "slip", DA: "løft løs af" },
    tbl: { EN: "through the back loop", DA: "drejet" },
    inc: { EN: "increase", DA: "udtagning" },
    dec: { EN: "decrease", DA: "indtagning" },
    rs: { EN: "right side", DA: "retsiden" },
    ws: { EN: "wrong side", DA: "vrangsiden" },
    beg: { EN: "beginning", DA: "begyndelsen" },
    rep: { EN: "repeat", DA: "gentag" },
    co: { EN: "cast on", DA: "slå op" },
    bo: { EN: "bind off", DA: "luk af" },
    rem: { EN: "remaining", DA: "resterende" },
    approx: { EN: "approximately", DA: "cirka" },
  },
} as const;
