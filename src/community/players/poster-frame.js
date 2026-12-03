export function posterFrameStyle(frame) {
  if (!frame) return undefined;
  const position = frame.x + '% ' + frame.y + '%';
  return { objectPosition: position, transformOrigin: position, transform: 'scale(' + (frame.zoom ?? 1) + ')' };
}
