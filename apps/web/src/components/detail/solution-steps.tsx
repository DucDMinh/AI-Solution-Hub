import * as React from 'react';

const STEP_MARKER = /(?:^|(?<=[\s;；]))(Bước[^\S\r\n]+\d+[^\S\r\n]*:|\d+\)|\d+\.(?=[^\S\r\n]|$))[^\S\r\n]*/giu;

function lineMarkers(line: string) {
  const markers = Array.from(line.matchAll(STEP_MARKER), (match) => ({
    start: match.index,
    end: match.index + match[0].length,
    kind: match[1].slice(-1),
    number: Number(/\d+/.exec(match[1])?.[0]),
  }));
  const firstCandidate = markers[0];
  if (!firstCandidate) return [];
  const prefix = line.slice(0, firstCandidate.start).trimEnd();
  const startsLine = prefix === '';
  // Một câu dẫn không kết thúc bằng dấu hai chấm cần nhãn Bước để xác định đầu chuỗi.
  const firstIndex = startsLine || /[:：]$/.test(prefix) ? 0 : markers.findIndex((marker) => marker.kind === ':');
  if (firstIndex < 0) return [];
  const first = markers[firstIndex];

  // Phần thụt đầu dòng thuộc nhãn, để dòng trước không có thêm một hàng chỉ chứa khoảng trắng.
  const steps = [startsLine ? { ...first, start: 0 } : first];
  for (const marker of markers.slice(firstIndex + 1)) {
    const previous = steps[steps.length - 1];
    const between = line.slice(previous.end, marker.start);
    const body = between.trimEnd();
    if (marker.kind === ':' || /[;；]$/.test(body)) {
      steps.push(marker);
      continue;
    }

    // Dấu chấm còn có thể kết thúc câu sau một số, nên cần ranh giới rõ hơn trong cùng dòng.
    const hasBoundary = /\p{Sentence_Terminal}$/u.test(body) || between.length - body.length >= 2 || between.endsWith('\t');
    if (body && marker.kind === previous.kind && marker.number > previous.number && (marker.kind === ')' || hasBoundary)) {
      steps.push(marker);
    }
  }
  return startsLine || steps.length >= 2 ? steps : [];
}

export function SolutionSteps({ text }: { text: string }) {
  const markers = Array.from(text.matchAll(/[^\r\n]+/g)).flatMap(({ 0: line, index }) =>
    lineMarkers(line).map(({ start, end }) => ({ start: index + start, end: index + end })),
  );
  if (markers.length === 0) return <p className="whitespace-pre-wrap">{text}</p>;

  const intro = text.slice(0, markers[0].start);
  return (
    <>
      {intro ? <p className="whitespace-pre-wrap">{intro}</p> : null}
      <ol role="list" className="grid list-none grid-cols-[fit-content(35%)_minmax(0,1fr)] gap-x-3 gap-y-2">
        {markers.map(({ start, end }, index) => (
          <li key={start} className="col-span-full grid grid-cols-subgrid items-start">
            <span className="font-semibold">{text.slice(start, end)}</span>
            <span className="min-w-0 whitespace-pre-wrap">{text.slice(end, markers[index + 1]?.start)}</span>
          </li>
        ))}
      </ol>
    </>
  );
}
