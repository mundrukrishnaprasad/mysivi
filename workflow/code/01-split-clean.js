// Normalize the Apify actor payload into a predictable shape.
// Field names drift between actor versions, so every lookup has fallbacks.

const cfg = $('Config').first().json;
const raw = $input.first().json;
const list = Array.isArray(raw) ? raw : (raw.items || raw.data || []);
const limit = Math.min(Number(cfg.limit) || 20, list.length);

const stripHtml = (value = '') =>
  String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const pick = (obj, paths) => {
  for (const path of paths) {
    const value = path
      .split('.')
      .reduce((acc, key) => (acc == null ? acc : acc[key]), obj);
    if (value) return value;
  }
  return '';
};

return list.slice(0, limit).map((ad, index) => {
  const snapshot = ad.snapshot || {};
  const images = snapshot.images || [];
  const videos = snapshot.videos || [];

  return {
    json: {
      idx: index,
      ad_id: ad.ad_archive_id || ad.adArchiveID || ad.id || 'ad_' + index,
      page_name: ad.page_name || ad.pageName || '',
      start_date: ad.start_date || ad.startDate || '',
      platforms: ad.publisher_platform || ad.publisherPlatform || [],
      title: pick(snapshot, ['title', 'link_title']),
      body: stripHtml(pick(snapshot, ['body.text', 'body.markup', 'link_description'])).slice(0, 800),
      cta: pick(snapshot, ['cta_text', 'cta_type', 'cta']),
      link: pick(snapshot, ['link_url', 'linkUrl']),
      image_url: pick(images[0] || {}, ['original_image_url', 'resized_image_url']),
      video_url: pick(videos[0] || {}, ['video_sd_url', 'video_hd_url']),
    },
  };
});
