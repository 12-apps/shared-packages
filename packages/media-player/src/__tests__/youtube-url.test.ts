import { describe, expect, it } from 'vitest';

import { parseYouTubeUrl } from '../index';
import { isYouTubeVideoId, youtubeShapedStillUrl, youtubeThumbnailUrl } from '../youtube-url';

const ID = 'dQw4w9WgXcQ';

describe('parseYouTubeUrl', () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`, 'a watch link'],
    [`https://youtube.com/watch?v=${ID}&t=42s`, 'a watch link with a time'],
    [`https://m.youtube.com/watch?v=${ID}`, 'a mobile watch link'],
    [`https://www.youtube.com/watch?list=PLabcdefghijk&v=${ID}`, 'a watch link inside a playlist, v after list'],
    [`https://youtu.be/${ID}`, 'a short link'],
    [`https://youtu.be/${ID}?si=abc`, 'a short link with a share tag'],
    [`https://www.youtube.com/shorts/${ID}`, 'a short'],
    [`https://www.youtube.com/embed/${ID}`, 'an embed'],
    [`https://www.youtube.com/live/${ID}`, 'a live'],
    [`https://www.youtube.com/live/${ID}/`, 'a live with a trailing slash'],
    [`  https://youtu.be/${ID}  `, 'a link with spaces around it'],
    [`HTTPS://WWW.YOUTUBE.COM/watch?v=${ID}`, 'a link in capitals (host and scheme)'],
  ])('reads %s (%s)', (address) => expect(parseYouTubeUrl(address)).toBe(ID));

  it('keeps the case of the id, which is part of it', () => {
    expect(parseYouTubeUrl('https://youtu.be/AbCdEfGhIjK')).toBe('AbCdEfGhIjK');
    expect(parseYouTubeUrl('https://youtu.be/a_b-c_d-e_f')).toBe('a_b-c_d-e_f');
  });

  it.each([
    ['http://youtu.be/dQw4w9WgXcQ', 'plain http'],
    ['https://vimeo.com/123456', 'another site'],
    ['https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', 'a lookalike host (suffix)'],
    ['https://evilyoutube.com/watch?v=dQw4w9WgXcQ', 'a lookalike host (prefix)'],
    ['https://notyoutu.be/dQw4w9WgXcQ', 'a lookalike short host'],
    ['https://youtube.com@evil.test/watch?v=dQw4w9WgXcQ', 'user-info naming YouTube, host elsewhere'],
    ['https://evil.test/?u=https://youtu.be/dQw4w9WgXcQ', 'a link inside another address'],
    ['https://www.youtube.com/watch?v=short', 'an id that is too short'],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQextra', 'an id that is too long'],
    ['https://www.youtube.com/watch?v=dQw4w9Wg%20Q', 'an id with an illegal character'],
    ['https://www.youtube.com/watch', 'no id'],
    ['https://www.youtube.com/playlist?list=PLabcdefghijklmnopqrstuvwxyz012345', 'a playlist and no video'],
    ['https://www.youtube.com/watch?list=PLabcdefghijklmnopqrstuvwxyz012345', 'a watch page with a list and no v'],
    ['https://www.youtube.com/channel/UCabcdefghijk', 'a channel'],
    ['https://www.youtube.com/@somechannel', 'a handle'],
    ['https://www.youtube.com/embed/videoseries?list=PLabcdefghijk', 'an embedded playlist'],
    ['https://www.youtube.com/embed/live_stream?channel=UCabcdefghijklmnopqrstuv', 'a channel live address'],
    ['https://www.youtube.com/watch?v=live_stream', 'a reserved word as v'],
    ['https://youtu.be/videoseries', 'a reserved word on the short host'],
    ['https://user:pw@youtu.be/dQw4w9WgXcQ', 'credentials'],
    ['https://youtu.be:8443/dQw4w9WgXcQ', 'a port'],
    ['javascript:alert(1)', 'a script address'],
    ['youtu.be/dQw4w9WgXcQ', 'no scheme'],
    ['dQw4w9WgXcQ', 'a bare id'],
    ['   ', 'blanks'],
    ['', 'nothing'],
  ])('refuses %s (%s)', (address) => expect(parseYouTubeUrl(address)).toBeNull());

  it('refuses a value that is not a string', () => {
    expect(parseYouTubeUrl(undefined as unknown as string)).toBeNull();
    expect(parseYouTubeUrl(null as unknown as string)).toBeNull();
  });
});

describe('YouTube ids', () => {
  it('knows the shape of an id', () => {
    expect(isYouTubeVideoId(ID)).toBe(true);
    expect(isYouTubeVideoId('')).toBe(false);
    expect(isYouTubeVideoId('dQw4w9WgXc')).toBe(false);
    expect(isYouTubeVideoId('dQw4w9WgXc!')).toBe(false);
    expect(isYouTubeVideoId('live_stream')).toBe(false);
    expect(isYouTubeVideoId('videoseries')).toBe(false);
  });

  it('points at the stills on the image host: the 16:9 one, and the one in the shape of the video', () => {
    expect(youtubeThumbnailUrl(ID)).toBe(`https://i.ytimg.com/vi/${ID}/mqdefault.jpg`);
    expect(youtubeShapedStillUrl(ID)).toBe(`https://i.ytimg.com/vi/${ID}/oar2.jpg`);
  });
});
