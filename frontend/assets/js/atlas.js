export const scopeLabels = {
  city: 'місто', region: 'регіон', country: 'країна', area: 'мовний ареал'
};

export function variantLabel(term) {
  const action = term.hasAudio ? 'Слухати' : 'Озвучити';
  return [term.language.toUpperCase(), term.text, term.contextUk, action].filter(Boolean).join(' · ');
}
