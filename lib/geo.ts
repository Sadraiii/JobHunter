// Approximate coordinates for Danish cities and towns, used to estimate the
// commuting distance between Samar's home and a job's location when both can
// be recognised. Straight-line distance × 1.25 approximates road distance.
// If a location can't be recognised, distance is left unknown (never guessed).

const PLACES: Record<string, [number, number]> = {
  "københavn": [55.6761, 12.5683], "kobenhavn": [55.6761, 12.5683], "copenhagen": [55.6761, 12.5683],
  "frederiksberg": [55.6786, 12.5338], "valby": [55.6617, 12.5167], "vanløse": [55.6873, 12.4917],
  "brønshøj": [55.7046, 12.4985], "nørrebro": [55.6939, 12.5486], "østerbro": [55.7072, 12.5776],
  "amager": [55.6400, 12.6000], "kastrup": [55.6350, 12.6470], "tårnby": [55.6300, 12.6000],
  "hellerup": [55.7300, 12.5700], "gentofte": [55.7500, 12.5500], "lyngby": [55.7704, 12.5038],
  "kongens lyngby": [55.7704, 12.5038], "søborg": [55.7300, 12.5100], "gladsaxe": [55.7333, 12.4833],
  "herlev": [55.7236, 12.4398], "ballerup": [55.7316, 12.3633], "glostrup": [55.6667, 12.4000],
  "albertslund": [55.6569, 12.3638], "brøndby": [55.6500, 12.4200], "hvidovre": [55.6572, 12.4736],
  "rødovre": [55.6806, 12.4537], "ishøj": [55.6153, 12.3519], "vallensbæk": [55.6236, 12.3850],
  "taastrup": [55.6517, 12.2928], "høje-taastrup": [55.6567, 12.2700], "greve": [55.5833, 12.3000],
  "solrød": [55.5361, 12.1833], "køge": [55.4580, 12.1821], "roskilde": [55.6415, 12.0803],
  "ballerup kommune": [55.7316, 12.3633], "måløv": [55.7500, 12.3200], "smørum": [55.7400, 12.3000],
  "farum": [55.8086, 12.3600], "værløse": [55.7826, 12.3731], "birkerød": [55.8473, 12.4277],
  "allerød": [55.8700, 12.3600], "hillerød": [55.9267, 12.3109], "hørsholm": [55.8806, 12.5000],
  "rungsted": [55.8840, 12.5400], "helsingør": [56.0361, 12.6136], "frederikssund": [55.8396, 12.0690],
  "holte": [55.8100, 12.4700], "virum": [55.7970, 12.4730], "bagsværd": [55.7614, 12.4547],
  "dragør": [55.5933, 12.6717], "ørestad": [55.6290, 12.5790], "nordhavn": [55.7130, 12.5980],
  "holbæk": [55.7175, 11.7128], "ringsted": [55.4426, 11.7902], "slagelse": [55.4028, 11.3546],
  "næstved": [55.2299, 11.7609], "kalundborg": [55.6795, 11.0886], "vordingborg": [55.0080, 11.9105],
  "nykøbing falster": [54.7691, 11.8743], "sorø": [55.4319, 11.5560], "korsør": [55.3333, 11.1500],
  "faxe": [55.2560, 12.1190], "stege": [54.9870, 12.2840], "haslev": [55.3237, 11.9634],
  "odense": [55.4038, 10.4024], "svendborg": [55.0598, 10.6068], "nyborg": [55.3127, 10.7896],
  "middelfart": [55.5059, 9.7300], "assens": [55.2700, 9.9000], "faaborg": [55.0950, 10.2420],
  "aarhus": [56.1629, 10.2039], "århus": [56.1629, 10.2039], "risskov": [56.1900, 10.2300],
  "viby": [56.1300, 10.1600], "brabrand": [56.1500, 10.1100], "skanderborg": [56.0340, 9.9300],
  "silkeborg": [56.1697, 9.5451], "randers": [56.4607, 10.0364], "horsens": [55.8607, 9.8503],
  "vejle": [55.7093, 9.5357], "kolding": [55.4904, 9.4722], "fredericia": [55.5657, 9.7526],
  "esbjerg": [55.4765, 8.4594], "herning": [56.1393, 8.9738], "ikast": [56.1388, 9.1580],
  "holstebro": [56.3601, 8.6161], "struer": [56.4910, 8.5940], "viborg": [56.4532, 9.4020],
  "skive": [56.5667, 9.0333], "aalborg": [57.0488, 9.9217], "nørresundby": [57.0590, 9.9230],
  "hjørring": [57.4642, 9.9823], "frederikshavn": [57.4407, 10.5366], "thisted": [56.9552, 8.6946],
  "sønderborg": [54.9138, 9.7922], "aabenraa": [55.0443, 9.4174], "haderslev": [55.2494, 9.4876],
  "tønder": [54.9333, 8.8667], "ribe": [55.3283, 8.7616], "varde": [55.6200, 8.4800],
  "grindsted": [55.7570, 9.1020], "billund": [55.7300, 9.1100], "ringkøbing": [56.0900, 8.2440],
  "grenaa": [56.4160, 10.8780], "ebeltoft": [56.1944, 10.6821], "hobro": [56.6383, 9.7929],
  "brønderslev": [57.2700, 9.9400], "nykøbing mors": [56.7950, 8.8600], "lemvig": [56.5480, 8.3100],
  "bornholm": [55.1000, 14.9000], "rønne": [55.1000, 14.7000],
};

const REGIONS = new Set(["hovedstaden", "storkøbenhavn", "sjælland", "fyn", "jylland", "midtjylland", "nordjylland", "sydjylland", "region hovedstaden", "region sjælland", "danmark", "hele landet", "remote"]);

export function lookupPlace(text: string): [number, number] | null {
  const t = text.toLowerCase().replace(/\d{4}/g, " ").replace(/[()]/g, " ");
  // Longest names first so "nykøbing falster" wins over generic matches.
  const names = Object.keys(PLACES).sort((a, b) => b.length - a.length);
  for (const name of names) {
    const re = new RegExp(`(^|[^a-zæøå])${name.replace(/[-]/g, "\\-")}($|[^a-zæøå])`);
    if (re.test(t)) return PLACES[name];
  }
  return null;
}

export function isRegionOnly(text: string) {
  return REGIONS.has(text.trim().toLowerCase());
}

export function estimateCommuteKm(from: string, to: string): number | null {
  const a = lookupPlace(from);
  const b = lookupPlace(to);
  if (!a || !b) return null;
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 1.25);
}
