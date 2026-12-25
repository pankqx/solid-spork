// Sample MongoDB databases. Film titles, people and shops are invented.
import { MongoDb } from '@/engine/mongo/engine'
import { Shell } from '@/engine/mongo/shell'

const films = `
db.films.insertMany([
 { _id: 1, title: 'Monsoon Platform', year: 2019, language: 'Kannada', minutes: 128, genres: ['drama', 'romance'], rating: 8.1, votes: 5400, director: { name: 'Anitha Rao', city: 'Mysuru' }, cast: [{ name: 'Dev', role: 'lead', fee: 40 }, { name: 'Isha', role: 'lead', fee: 55 }] },
 { _id: 2, title: 'The Last Tiffin', year: 2021, language: 'Hindi', minutes: 104, genres: ['comedy'], rating: 7.2, votes: 8800, director: { name: 'Faiz Ali', city: 'Mumbai' }, cast: [{ name: 'Rehan', role: 'lead', fee: 60 }] },
 { _id: 3, title: 'Coconut Republic', year: 2023, language: 'Malayalam', minutes: 141, genres: ['comedy', 'drama'], rating: 8.7, votes: 12100, director: { name: 'Sreeja Nair', city: 'Kochi' }, cast: [{ name: 'Basil', role: 'lead', fee: 35 }, { name: 'Isha', role: 'cameo', fee: 10 }] },
 { _id: 4, title: 'Signal 47', year: 2022, language: 'Telugu', minutes: 155, genres: ['action', 'thriller'], rating: 6.4, votes: 20300, director: { name: 'K. Varma', city: 'Hyderabad' }, cast: [{ name: 'Arjun', role: 'lead', fee: 120 }, { name: 'Dev', role: 'villain', fee: 45 }] },
 { _id: 5, title: 'Quiet Harbour', year: 2020, language: 'Konkani', minutes: 96, genres: ['drama'], rating: 7.9, votes: 900, director: { name: 'Anitha Rao', city: 'Mysuru' }, cast: [{ name: 'Lorna', role: 'lead', fee: 12 }] },
 { _id: 6, title: 'Paper Kites', year: 2024, language: 'Tamil', minutes: 133, genres: ['drama', 'family'], rating: 9.0, votes: 15000, director: { name: 'M. Selvi', city: 'Chennai' }, cast: [{ name: 'Kavya', role: 'lead', fee: 50 }, { name: 'Rehan', role: 'support', fee: 25 }] },
 { _id: 7, title: 'Night Bus to Hampi', year: 2024, language: 'Kannada', minutes: 118, genres: ['thriller', 'mystery'], rating: 7.6, votes: 6100, director: { name: 'Pranav Bhat', city: 'Bengaluru' }, cast: [{ name: 'Isha', role: 'lead', fee: 70 }] },
 { _id: 8, title: 'Untitled Draft', year: 2025, language: 'Hindi', genres: [], rating: null, votes: 0, director: { name: 'Faiz Ali', city: 'Mumbai' }, cast: [] }
])
db.theatres.insertMany([
 { _id: 'T1', name: 'Rupavani', city: 'Mangaluru', screens: 3, showing: [3, 5, 7] },
 { _id: 'T2', name: 'Navrang', city: 'Bengaluru', screens: 5, showing: [4, 6, 7] },
 { _id: 'T3', name: 'Shenoy', city: 'Kochi', screens: 2, showing: [3] }
])`
const bazaar = `
db.users.insertMany([
 { _id: 'u1', name: 'Nisha', email: 'nisha@mail.test', city: 'Bengaluru', joined: ISODate('2025-01-10'), addresses: [{ label: 'home', city: 'Bengaluru', pin: 560001 }, { label: 'work', city: 'Bengaluru', pin: 560103 }], wallet: 250 },
 { _id: 'u2', name: 'Omkar', email: 'omkar@mail.test', city: 'Pune', joined: ISODate('2025-01-22'), addresses: [{ label: 'home', city: 'Pune', pin: 411001 }], wallet: 0 },
 { _id: 'u3', name: 'Zoya', email: 'zoya@mail.test', city: 'Delhi', joined: ISODate('2025-02-03'), addresses: [], wallet: 1200, phone: '9900011122' },
 { _id: 'u4', name: 'Harish', city: 'Bengaluru', joined: ISODate('2025-02-14'), addresses: [{ label: 'home', city: 'Mysuru', pin: 570001 }], wallet: 75 },
 { _id: 'u5', name: 'Leela', email: 'leela@mail.test', city: 'Chennai', joined: ISODate('2025-03-01'), addresses: [{ label: 'home', city: 'Chennai', pin: 600004 }], wallet: 540 }
])
db.products.insertMany([
 { _id: 1, name: 'Filter coffee', category: 'grocery', price: 320, stock: 40, tags: ['drink', 'south'], specs: { weight: 500, unit: 'g' } },
 { _id: 2, name: 'Basmati rice', category: 'grocery', price: 680, stock: 25, tags: ['staple'], specs: { weight: 5, unit: 'kg' } },
 { _id: 3, name: 'Steel tumbler set', category: 'kitchen', price: 450, stock: 12, tags: ['steel', 'gift'], specs: { pieces: 6 } },
 { _id: 4, name: 'Cotton bedsheet', category: 'home', price: 899, stock: 8, tags: ['cotton', 'gift'], specs: { size: 'double' } },
 { _id: 5, name: 'Clay lamp pair', category: 'home', price: 150, stock: 60, tags: ['festival', 'gift'], specs: { pieces: 2 } },
 { _id: 6, name: 'Pressure cooker', category: 'kitchen', price: 1999, stock: 5, tags: ['steel'], specs: { litres: 3 } },
 { _id: 7, name: 'Jaggery', category: 'grocery', price: 95, stock: 0, tags: ['south', 'sweet'], specs: { weight: 1, unit: 'kg' } },
 { _id: 8, name: 'Notebook pack', category: 'stationery', price: 180, stock: 100, tags: [], specs: { pieces: 5 } }
])
db.orders.insertMany([
 { _id: 1, user: 'u1', at: ISODate('2025-03-02T10:15:00Z'), status: 'delivered', items: [{ product: 1, qty: 2, price: 310 }, { product: 5, qty: 4, price: 150 }], paid: { by: 'upi', amount: 1220 } },
 { _id: 2, user: 'u2', at: ISODate('2025-03-05T18:40:00Z'), status: 'delivered', items: [{ product: 2, qty: 1, price: 680 }], paid: { by: 'card', amount: 680 } },
 { _id: 3, user: 'u1', at: ISODate('2025-03-20T09:05:00Z'), status: 'delivered', items: [{ product: 3, qty: 1, price: 450 }, { product: 1, qty: 1, price: 320 }], paid: { by: 'upi', amount: 770 } },
 { _id: 4, user: 'u3', at: ISODate('2025-04-01T21:30:00Z'), status: 'cancelled', items: [{ product: 6, qty: 1, price: 1999 }], paid: { by: 'card', amount: 0 } },
 { _id: 5, user: 'u5', at: ISODate('2025-04-11T07:55:00Z'), status: 'delivered', items: [{ product: 4, qty: 2, price: 899 }, { product: 5, qty: 2, price: 150 }], paid: { by: 'cash', amount: 2098 } },
 { _id: 6, user: 'u4', at: ISODate('2025-04-15T12:00:00Z'), status: 'shipped', items: [{ product: 8, qty: 5, price: 180 }], paid: { by: 'upi', amount: 900 } },
 { _id: 7, user: 'u1', at: ISODate('2025-05-02T16:20:00Z'), status: 'shipped', items: [{ product: 6, qty: 1, price: 1949 }], paid: { by: 'upi', amount: 1949 } },
 { _id: 8, user: 'u9', at: ISODate('2025-05-09T11:11:00Z'), status: 'placed', items: [{ product: 7, qty: 3, price: 95 }, { product: 8, qty: 1, price: 180 }], paid: { by: 'cash', amount: 465 } }
])`
/** Three thousand trips, for the lessons about indexes. */
function trips(db: MongoDb, n = 3000) {
  const cities = ['Bengaluru', 'Mangaluru', 'Mysuru', 'Hyderabad', 'Chennai', 'Kochi', 'Pune', 'Delhi'], c = db.coll('trips')
  let seed = 7
  const r = (k: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * k) }
  for (let i = 1; i <= n; i++) c.docs.push({ _id: i, rider: 1 + r(400), city: cities[r(8)]!, fare: 60 + r(840), status: ['done', 'done', 'done', 'done', 'cancelled', 'booked'][r(6)]!, at: new Date(Date.UTC(2025, 0, 1) + i * 9000000), tags: r(3) ? [['pool', 'night', 'airport'][r(3)]!] : [] })
  db.touch(c)
}
export const MONGO_WORLDS = {
  films: { title: 'Films', about: 'Films, their casts and the theatres showing them', js: films },
  bazaar: { title: 'Bazaar', about: 'Users, products and orders with their items inside', js: bazaar },
  trips: { title: 'Trips', about: 'Three thousand taxi trips for index practice', js: '' },
  blank: { title: 'Empty', about: 'Nothing yet. Insert your own documents', js: '' },
} as const
export type MongoWorldName = keyof typeof MONGO_WORLDS
export function openMongo(name: MongoWorldName, setup = ''): Shell {
  const db = new MongoDb(name === 'blank' ? 'test' : name)
  if (name === 'trips') trips(db)
  const sh = new Shell(db)
  const bad = sh.run(MONGO_WORLDS[name].js + '\n' + setup).find((r) => r.k === 'err')
  if (bad?.k === 'err') throw new Error(`${bad.type}: ${bad.msg} in ${bad.sql.slice(0, 120)}`)
  return sh
}
