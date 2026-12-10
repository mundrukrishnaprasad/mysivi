// Normalize the Apify actor payload into a predictable shape.
// Field names drift between actor versions and DCO creatives store copy/media
// inside snapshot.cards[], so every lookup checks both snake_case and camelCase
// plus card[0] fallbacks while filtering unresolved {{...}} template tags.

const cfg = $('Config').first().json;

// n8n splits an array response into one item per ad, while the local harness
// passes a single item whose json is the whole array. Support both shapes.
const items = $input.all().map((item) => item.json);
const raw = items[0];
const list =
  items.length === 1 && Array.isArray(raw)
    ? raw
    : items.length === 1 && raw && Array.isArray(raw.items)
      ? raw.items
      : items.length === 1 && raw && Array.isArray(raw.data)
        ? raw.data
        : items;
const limit = Math.min(Number(cfg.limit) || 20, list.length);

const stripHtml = (value = '') =>
  String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const isTemplatePlaceholder = (value) =>
  /^\s*\{\{[^}]+\}\}\s*$/.test(String(value || ''));

const pickFrom = (sources, { rejectTemplates = false } = {}) => {
  for (const [obj, paths] of sources) {
    if (!obj || typeof obj !== 'object') continue;
    for (const path of paths) {
      const value = path
        .split('.')
        .reduce((acc, key) => (acc == null ? acc : acc[key]), obj);
      if (value == null || value === '') continue;
      if (rejectTemplates && isTemplatePlaceholder(value)) continue;
      return value;
    }
  }
  return '';
};

const formatDate = (ad) => {
  const candidates = [ad.startDateFormatted, ad.start_date, ad.startDate];
  for (const rawDate of candidates) {
    if (rawDate == null || rawDate === '') continue;
    if (typeof rawDate === 'string') {
      const iso = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
      if (iso) return iso[1];
      const parsed = Date.parse(rawDate);
      if (Number.isFinite(parsed)) return new Date(parsed).toISOString().slice(0, 10);
    }
    if (typeof rawDate === 'number' && Number.isFinite(rawDate)) {
      const ms = rawDate < 1e12 ? rawDate * 1000 : rawDate;
      return new Date(ms).toISOString().slice(0, 10);
    }
  }
  return '';
};

const formatCtaType = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();

return list.slice(0, limit).map((ad, index) => {
  const snapshot = ad.snapshot || {};
  const cards = Array.isArray(snapshot.cards) ? snapshot.cards : [];
  const card0 = cards[0] || {};
  const images = Array.isArray(snapshot.images) ? snapshot.images : [];
  const videos = Array.isArray(snapshot.videos) ? snapshot.videos : [];
  const image0 = images[0] || {};
  const video0 = videos[0] || {};

  const adId = String(
    ad.ad_archive_id || ad.adArchiveID || ad.adArchiveId || ad.adId || ad.id || 'ad_' + index,
  );

  const rawTitle =
    pickFrom(
      [
        [snapshot, ['title', 'link_title', 'linkTitle']],
        [card0, ['title', 'link_title', 'linkTitle']],
      ],
      { rejectTemplates: true },
    ) ||
    pickFrom([
      [snapshot, ['title', 'link_title', 'linkTitle']],
      [card0, ['title', 'link_title', 'linkTitle']],
    ]);

  const rawBody =
    pickFrom(
      [
        [snapshot, ['body.text', 'body.markup', 'link_description', 'linkDescription']],
        [card0, ['body', 'body.text', 'link_description', 'linkDescription']],
      ],
      { rejectTemplates: true },
    ) ||
    pickFrom([
      [snapshot, ['body.text', 'body.markup', 'link_description', 'linkDescription']],
      [card0, ['body', 'body.text', 'link_description', 'linkDescription']],
    ]);

  const rawCta = pickFrom([
    [snapshot, ['cta_text', 'ctaText', 'cta']],
    [card0, ['cta_text', 'ctaText', 'cta']],
  ]);
  const ctaType = pickFrom([
    [snapshot, ['cta_type', 'ctaType']],
    [card0, ['cta_type', 'ctaType']],
  ]);

  const videoSdUrl = pickFrom([
    [video0, ['video_sd_url', 'videoSdUrl']],
    [card0, ['video_sd_url', 'videoSdUrl']],
  ]);
  const videoHdUrl = pickFrom([
    [video0, ['video_hd_url', 'videoHdUrl']],
    [card0, ['video_hd_url', 'videoHdUrl']],
  ]);

  const imageUrl = pickFrom([
    [image0, ['original_image_url', 'originalImageUrl', 'resized_image_url', 'resizedImageUrl']],
    [
      card0,
      [
        'original_image_url',
        'originalImageUrl',
        'resized_image_url',
        'resizedImageUrl',
        'video_preview_image_url',
        'videoPreviewImageUrl',
      ],
    ],
  ]);

  const displayFormat = snapshot.displayFormat || snapshot.display_format || '';

  return {
    json: {
      idx: index,
      ad_id: adId,
      ad_library_url: 'https://www.facebook.com/ads/library/?id=' + encodeURIComponent(adId),
      page_name: ad.page_name || ad.pageName || snapshot.page_name || snapshot.pageName || '',
      start_date: formatDate(ad),
      platforms: ad.publisher_platform || ad.publisherPlatform || [],
      display_format: displayFormat,
      card_count: cards.length,
      title: stripHtml(rawTitle).slice(0, 240),
      body: stripHtml(rawBody).slice(0, 800),
      cta: stripHtml(rawCta || formatCtaType(ctaType)),
      link: pickFrom([
        [snapshot, ['link_url', 'linkUrl']],
        [card0, ['link_url', 'linkUrl']],
      ]),
      image_url: imageUrl,
      video_url: videoSdUrl || videoHdUrl,
      video_hd_url: videoHdUrl,
    },
  };
});
