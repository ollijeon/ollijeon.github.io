// 이 파일이 하는 일: 검사하면서 잰 소리·화면 숫자로 "이 영상에서 손보면 좋을 곳" 편집 팁을 만든다.
// 고장(check.js)과 달리 올려도 되는 작은 것들이다. 점수는 없고, 잰 것만 말한다. 기준 숫자는 TIP_RULES만 고치면 된다.
'use strict';

const TIP_RULES = {
  OPENING: 30,       // 처음 30초는 시청자가 가장 많이 나가는 구간이라 더 꼼꼼히 본다
  GAP_EARLY: 1.0,    // 처음 30초: 1초 이상 조용하면 알림
  GAP_LATER: 1.5,    // 그 뒤: 1.5초 이상
  SLOW_EARLY: 4,     // 처음 30초: 화면 변화가 거의 없는 시간 4초 이상
  SLOW_LATER: 10,    // 그 뒤: 10초 이상
  SOFT_DB: 10,       // 전체보다 10 작게 3초 넘게
  LOUD_DB: 7,        // 전체보다 7 크게
  PER_KIND: 4,       // 같은 종류 팁은 4개까지
};

function makeTips(info, vs, as, probs) {
  const R = TIP_RULES, dur = info.duration, tips = [];
  const hit = (s, e) => probs.some(p => p.s !== undefined && p.s - 1 <= e && s <= (p.e ?? p.s) + 1);   // 고장 카드와 같은 곳은 또 말하지 않는다
  const kind = (list) => tips.push(...list.slice(0, R.PER_KIND));
  const sec = (s, e) => (e - s).toFixed(1) + '초';

  if (as) {
    const gaps = as.gaps.filter(([s, e]) => s < dur - RULES.TAIL_OK && e - s >= (s < R.OPENING ? R.GAP_EARLY : R.GAP_LATER) && !hit(s, e));
    kind(gaps.map(([s, e]) => s < 0.2
      ? { s, e, text: `첫 소리가 ${sec(s, e)} 뒤에 시작`, fix: '시작하자마자 말이나 음악이 나오면 덜 지루합니다. 앞을 잘라 보세요.' }
      : { s, e, text: `${mmss(s)}에 ${sec(s, e)} 동안 조용함`, fix: '웃음이나 긴장을 위한 뜸이 아니면, 그 틈을 잘라 붙여 보세요.' }));

    // 3초씩 묶어 본 소리 크기 (as.segE = 0.1초마다의 소리 힘)
    if (as.lufs !== null && as.lufs >= RULES.QUIET_LUFS) {
      const soft = [], loud = [];
      const push = (list, t) => { const last = list[list.length - 1]; if (last && t <= last[1] + 0.5) last[1] = t + 3; else list.push([t, t + 3]); };
      for (let i = 0; i + 30 <= as.segE.length; i += 10) {
        let z = 0; for (let k = i; k < i + 30; k++) z += as.segE[k];
        const l = -0.691 + 10 * Math.log10(z / 30), t = i / 10;
        if (!(t < dur - RULES.TAIL_OK)) break;
        if (l > -60 && l < as.lufs - R.SOFT_DB) push(soft, t);
        if (l > as.lufs + R.LOUD_DB && l > -14) push(loud, t);
      }
      // 3초 묶음은 실제보다 일찍 잡히므로, 정말 커지는 순간으로 시작 시각을 당겨 맞춘다
      for (const x of loud) { let i = Math.round(x[0] * 10); while (i < x[1] * 10 && !(-0.691 + 10 * Math.log10(as.segE[i]) > as.lufs + R.LOUD_DB)) i++; if (i < x[1] * 10) x[0] = i / 10; }
      kind(loud.filter(([s, e]) => !hit(s, e)).map(([s, e]) => ({ s, e, text: `${mmss(s)}쯤 소리가 갑자기 커짐`, fix: '이어폰으로 들으면 놀랄 수 있습니다. 노린 효과가 아니면 그 클립 볼륨을 조금 내려 보세요.' })));
      kind(soft.filter(([s, e]) => !hit(s, e) && !as.gaps.some(([a, b]) => a < e && b > s)).map(([s, e]) => ({ s, e, text: `${mmss(s)}쯤 다른 곳보다 소리가 작음`, fix: '말하는 장면이면 그 클립 볼륨을 올려 보세요.' })));
    }
    kind(as.clips.map(([s, e]) => ({ s, e, text: `${mmss(s)}에 소리가 꽉 차서 찌그러질 수 있음`, fix: '그 부분을 직접 들어 보고, 지직거리면 볼륨을 내려서 다시 내보내세요.' })));
    if (as.lufs !== null && as.lufs >= RULES.QUIET_LUFS && as.lufs < -16) tips.push({ text: '전체 소리를 조금 더 키워도 좋음', fix: '그대로 올려도 괜찮지만, 다른 유튜브 영상보다는 살짝 작습니다.' });
  }

  if (vs) {
    const slow = vs.slow.filter(([s, e]) => s < dur - RULES.TAIL_OK && e - s >= (s < R.OPENING ? R.SLOW_EARLY : R.SLOW_LATER)
      && !hit(s, e) && !vs.black.some(([a, b]) => a < e && b > s));
    kind(slow.map(([s, e]) => ({ s, e, text: `${mmss(s)}부터 ${howLong(e - s)} 동안 화면이 거의 그대로`,
      fix: s < R.OPENING ? '초반이라 지루할 수 있습니다. 확대(줌), 큰 자막, 컷 중 하나를 넣어 보세요.' : '설명하는 장면이 아니면 확대(줌)나 컷으로 한 번 바꿔 주면 좋습니다.' })));
    const head = vs.black.find(([s, e]) => s <= 0.05 && e <= RULES.HEAD_OK);
    if (head) tips.push({ s: 0, e: head[1], text: `맨 앞 검은 화면 ${sec(0, head[1])}`, fix: '바로 첫 장면이 보이게 잘라도 됩니다. 페이드 인을 넣은 거면 그대로 두세요.' });
  }

  tips.sort((a, b) => (a.s ?? Infinity) - (b.s ?? Infinity));
  return tips;
}
