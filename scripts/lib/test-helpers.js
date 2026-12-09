// Tiny assertion helper shared by the scripts/lib/*.test.js files (same output style as price-extract.test.js).
export function makeChecker() {
  let fail = 0;
  const eq = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    if (!ok) fail++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : `\n   got  ${JSON.stringify(got)}\n   want ${JSON.stringify(want)}`}`);
  };
  const done = () => {
    console.log(fail ? `\n${fail} FAILED` : '\nall passed');
    process.exit(fail ? 1 : 0);
  };
  return { eq, done };
}
