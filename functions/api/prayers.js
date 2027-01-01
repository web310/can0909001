// Cloudflare Pages Function: /api/prayers
// Serves the latest published Prayer & Thanksgiving items from public/canaan_master_data.json
// so deployed Cloudflare Pages clients stay synchronized with GitHub updates.

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  let prayersList = [];
  let exportedAt = null;

  try {
    const masterUrl = new URL(`/canaan_master_data.json?t=${Date.now()}`, url.origin);
    const masterRes = await fetch(masterUrl.toString());
    if (masterRes.ok) {
      const masterJson = await masterRes.json();
      if (Array.isArray(masterJson?.data?.prayers)) {
        prayersList = masterJson.data.prayers;
      }
      exportedAt = masterJson?.exportedAt || null;
    }
  } catch {}

  return new Response(
    JSON.stringify({
      success: true,
      exportedAt,
      data: prayersList
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Access-Control-Allow-Origin": "*"
      }
    }
  );
}
