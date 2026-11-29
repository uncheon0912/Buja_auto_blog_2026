export const blogThreadMode = 'blog';
export const linkError = '게시한 블로그 글의 http 또는 https 주소를 입력해주세요.';

export function blogLink(raw) {
  if (typeof raw!=='string' || raw.length>4000) throw Error(linkError);
  let url;
  try { url = new URL(raw.trim()); } catch { throw Error(linkError); }
  if (!['http:','https:'].includes(url.protocol) || !url.hostname.includes('.') || url.username || url.password) {
    throw Error(linkError);
  }
  return url.href;
}

export function validateThreadPost(raw, mode) {
  const value = typeof raw==='string' ? raw.trim() : '';
  if (mode!==blogThreadMode) {
    if ([...value].length<200 || [...value].length>300) throw Error('게시글을 공백 포함 200~300자로 입력해주세요.');
    return value;
  }
  const lines = value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const post = lines.join('\n');
  if (lines.length<4 || lines.length>5 || [...post].length>100) {
    throw Error('블로그 유입형 본문은 공백과 줄바꿈을 포함해 100자 이내, 4~5줄이어야 합니다.');
  }
  if (/(?:https?:\/\/|www\.|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|kr|io)\b)/i.test(post)) {
    throw Error('블로그 링크는 첫 댓글 입력칸에 넣어주세요.');
  }
  if (!/첫\s*댓글/.test(lines.at(-1))) throw Error('본문 마지막 줄에서 첫 댓글로 안내해주세요.');
  return post;
}
