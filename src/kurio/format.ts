export const art = ['emerald', 'violet', 'ivory', 'golden']

export function artwork(id: string) {
  const number = Number(id.split('-').at(-1)) || 1
  const index = (number - 1 + Number(id.startsWith('prism-'))) % art.length
  return '/kurio/' + art[index] + '.jpg'
}

export const eth = (value: string) => value + ' ETH'
