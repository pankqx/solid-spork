// The sample databases used across the course. All names and numbers are invented.
import { Database } from '@/engine/sql/engine'

const college = `
CREATE TABLE departments (id INT PRIMARY KEY, name VARCHAR(40) NOT NULL UNIQUE, building VARCHAR(20));
INSERT INTO departments VALUES (1,'Computer Science','Ganga'),(2,'Mathematics','Kaveri'),(3,'Physics','Kaveri'),(4,'Commerce','Netravati'),(5,'Philosophy',NULL);
CREATE TABLE students (id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(40) NOT NULL, city VARCHAR(30), dept_id INT, joined DATE NOT NULL, cgpa DECIMAL(4,2), FOREIGN KEY (dept_id) REFERENCES departments(id));
INSERT INTO students (id,name,city,dept_id,joined,cgpa) VALUES
(1,'Asha Rao','Mangaluru',1,'2024-07-15',8.90),(2,'Ravi Kumar','Mysuru',1,'2024-07-15',7.40),(3,'Meera Nair','Kochi',2,'2024-07-16',9.20),(4,'Imran Sheikh','Hyderabad',1,'2023-07-17',6.80),
(5,'Divya Shetty','Mangaluru',4,'2023-07-18',8.10),(6,'Karthik Iyer','Chennai',3,'2024-07-15',NULL),(7,'Sneha Patil','Pune',2,'2025-07-14',7.90),(8,'Arjun Reddy','Hyderabad',1,'2025-07-14',NULL),
(9,'Fatima Khan','Mangaluru',4,'2024-07-19',8.60),(10,'Joel Dsouza','Mangaluru',NULL,'2025-07-20',7.10),(11,'Priya Menon','Kochi',1,'2023-07-17',9.50),(12,'Vikram Singh',NULL,3,'2025-07-14',6.20);
CREATE TABLE courses (id INT PRIMARY KEY, title VARCHAR(50) NOT NULL, credits INT NOT NULL, dept_id INT, FOREIGN KEY (dept_id) REFERENCES departments(id));
INSERT INTO courses VALUES (101,'Databases',4,1),(102,'Operating Systems',4,1),(103,'Linear Algebra',3,2),(104,'Probability',3,2),(105,'Quantum Basics',4,3),(106,'Accounting',3,4),(107,'Logic',2,NULL);
CREATE TABLE enrollments (student_id INT, course_id INT, marks INT, enrolled_on DATE NOT NULL, PRIMARY KEY (student_id, course_id), FOREIGN KEY (student_id) REFERENCES students(id), FOREIGN KEY (course_id) REFERENCES courses(id));
INSERT INTO enrollments VALUES (1,101,91,'2025-08-01'),(1,102,78,'2025-08-01'),(1,103,85,'2025-08-02'),(2,101,64,'2025-08-01'),(2,102,NULL,'2025-08-03'),(3,103,97,'2025-08-01'),(3,104,93,'2025-08-01'),(3,101,88,'2025-08-04'),
(4,101,45,'2025-08-02'),(4,102,52,'2025-08-02'),(5,106,81,'2025-08-01'),(6,105,74,'2025-08-05'),(7,103,69,'2025-08-06'),(7,104,NULL,'2025-08-06'),(9,106,88,'2025-08-01'),(11,101,99,'2025-08-01'),(11,102,95,'2025-08-01'),(11,104,90,'2025-08-02'),(12,105,38,'2025-08-07');
CREATE TABLE professors (id INT PRIMARY KEY, name VARCHAR(40) NOT NULL, dept_id INT, salary INT NOT NULL, mentor_id INT, FOREIGN KEY (dept_id) REFERENCES departments(id));
INSERT INTO professors VALUES (1,'Dr. Lakshmi',1,145000,NULL),(2,'Dr. Bose',1,98000,1),(3,'Dr. Fernandes',2,120000,1),(4,'Dr. Gowda',3,110000,3),(5,'Dr. Hegde',4,87000,3),(6,'Dr. Anand',1,98000,2);
`
const shop = `
CREATE TABLE customers (id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(40) NOT NULL, email VARCHAR(60) UNIQUE, city VARCHAR(30) NOT NULL, signed_up DATE NOT NULL);
INSERT INTO customers (id,name,email,city,signed_up) VALUES (1,'Nisha','nisha@mail.test','Bengaluru','2025-01-10'),(2,'Omkar','omkar@mail.test','Pune','2025-01-22'),(3,'Zoya','zoya@mail.test','Delhi','2025-02-03'),(4,'Harish',NULL,'Bengaluru','2025-02-14'),
(5,'Leela','leela@mail.test','Chennai','2025-03-01'),(6,'Farhan','farhan@mail.test','Delhi','2025-03-09'),(7,'Tara','tara@mail.test','Bengaluru','2025-04-18'),(8,'Suresh',NULL,'Hubballi','2025-05-05');
CREATE TABLE products (id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(50) NOT NULL, category VARCHAR(20) NOT NULL, price DECIMAL(8,2) NOT NULL CHECK (price > 0), stock INT NOT NULL DEFAULT 0);
INSERT INTO products (id,name,category,price,stock) VALUES (1,'Filter coffee 500g','grocery',320.00,40),(2,'Basmati rice 5kg','grocery',680.00,25),(3,'Steel tumbler set','kitchen',450.00,12),(4,'Cotton bedsheet','home',899.00,8),(5,'Clay lamp pair','home',149.50,60),
(6,'Pressure cooker 3L','kitchen',1999.00,5),(7,'Jaggery 1kg','grocery',95.00,0),(8,'Notebook pack','stationery',180.00,100),(9,'Fountain pen','stationery',750.00,3),(10,'Coconut oil 1L','grocery',240.00,30);
CREATE TABLE orders (id INT PRIMARY KEY AUTO_INCREMENT, customer_id INT NOT NULL, ordered_on DATE NOT NULL, status ENUM('placed','shipped','delivered','cancelled') NOT NULL DEFAULT 'placed', FOREIGN KEY (customer_id) REFERENCES customers(id));
INSERT INTO orders (id,customer_id,ordered_on,status) VALUES (1,1,'2025-03-02','delivered'),(2,2,'2025-03-05','delivered'),(3,1,'2025-03-20','delivered'),(4,3,'2025-04-01','cancelled'),(5,5,'2025-04-11','delivered'),(6,4,'2025-04-15','delivered'),
(7,1,'2025-05-02','shipped'),(8,6,'2025-05-09','delivered'),(9,3,'2025-05-21','shipped'),(10,7,'2025-06-01','placed'),(11,2,'2025-06-03','placed'),(12,5,'2025-06-08','placed');
CREATE TABLE order_items (order_id INT, product_id INT, qty INT NOT NULL, price DECIMAL(8,2) NOT NULL, PRIMARY KEY (order_id, product_id), FOREIGN KEY (order_id) REFERENCES orders(id), FOREIGN KEY (product_id) REFERENCES products(id));
INSERT INTO order_items VALUES (1,1,2,310.00),(1,5,4,149.50),(2,2,1,680.00),(2,10,2,240.00),(3,3,1,450.00),(3,1,1,320.00),(4,6,1,1999.00),(5,4,2,899.00),(5,5,2,149.50),(6,8,5,180.00),(6,1,1,320.00),
(7,6,1,1949.00),(7,10,1,240.00),(8,2,2,680.00),(8,3,2,450.00),(9,1,3,320.00),(9,8,1,180.00),(10,4,1,899.00),(11,1,1,320.00),(11,2,1,680.00),(11,8,2,180.00),(12,5,10,140.00);
`
const league = `
CREATE TABLE teams (id INT PRIMARY KEY, name VARCHAR(30) NOT NULL, home VARCHAR(30) NOT NULL);
INSERT INTO teams VALUES (1,'Coastal Kites','Mangaluru'),(2,'Deccan Drums','Hyderabad'),(3,'Malabar Monsoon','Kochi'),(4,'Silk City Sparks','Mysuru');
CREATE TABLE players (id INT PRIMARY KEY, name VARCHAR(30) NOT NULL, team_id INT NOT NULL, role ENUM('bat','bowl','all') NOT NULL, FOREIGN KEY (team_id) REFERENCES teams(id));
INSERT INTO players VALUES (1,'Rohan',1,'bat'),(2,'Sameer',1,'all'),(3,'Kiran',1,'bowl'),(4,'Aditya',2,'bat'),(5,'Naveed',2,'bat'),(6,'Praveen',2,'bowl'),(7,'Sreejith',3,'bat'),(8,'Anoop',3,'all'),(9,'Basil',3,'bowl'),(10,'Manju',4,'bat'),(11,'Darshan',4,'all'),(12,'Nikhil',4,'bat');
CREATE TABLE matches (id INT PRIMARY KEY, played_on DATE NOT NULL, home_id INT NOT NULL, away_id INT NOT NULL, winner_id INT, FOREIGN KEY (home_id) REFERENCES teams(id), FOREIGN KEY (away_id) REFERENCES teams(id));
INSERT INTO matches VALUES (1,'2025-02-01',1,2,1),(2,'2025-02-03',3,4,4),(3,'2025-02-07',2,3,2),(4,'2025-02-10',4,1,1),(5,'2025-02-14',1,3,NULL),(6,'2025-02-18',2,4,2);
CREATE TABLE innings (match_id INT, player_id INT, runs INT NOT NULL, balls INT NOT NULL, not_out TINYINT(1) NOT NULL DEFAULT 0, PRIMARY KEY (match_id, player_id), FOREIGN KEY (match_id) REFERENCES matches(id), FOREIGN KEY (player_id) REFERENCES players(id));
INSERT INTO innings VALUES (1,1,72,45,1),(1,2,18,14,0),(1,4,55,40,0),(1,5,31,28,0),(2,7,40,37,0),(2,8,22,15,1),(2,10,63,41,1),(2,11,12,10,0),(2,12,9,11,0),(3,4,81,50,1),(3,5,7,9,0),(3,7,66,47,0),(3,8,35,20,0),
(4,1,24,20,0),(4,2,58,33,1),(4,10,30,26,0),(4,11,41,29,0),(5,1,50,38,0),(5,2,11,8,0),(5,7,50,42,1),(6,4,19,17,0),(6,5,88,52,1),(6,10,45,36,0),(6,12,45,30,0);
`
const bank = `
CREATE TABLE accounts (id INT PRIMARY KEY, holder VARCHAR(30) NOT NULL, balance DECIMAL(10,2) NOT NULL, CHECK (balance >= 0));
INSERT INTO accounts VALUES (1,'Asha',5000.00),(2,'Bilal',3000.00),(3,'Chitra',750.00),(4,'Deepak',12000.00);
CREATE TABLE transfers (id INT PRIMARY KEY AUTO_INCREMENT, from_id INT NOT NULL, to_id INT NOT NULL, amount DECIMAL(10,2) NOT NULL, made_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (from_id) REFERENCES accounts(id), FOREIGN KEY (to_id) REFERENCES accounts(id));
INSERT INTO transfers (id,from_id,to_id,amount,made_at) VALUES (1,4,1,1500.00,'2025-06-01 09:30:00'),(2,1,3,250.00,'2025-06-02 18:05:00');
`
/** A bigger table, because an index only shows its worth when there is something to skip. */
export function ridesSql(n = 6000): string {
  const cities = ['Bengaluru', 'Mangaluru', 'Mysuru', 'Hyderabad', 'Chennai', 'Kochi', 'Pune', 'Delhi'], st = ['done', 'done', 'done', 'done', 'done', 'done', 'done', 'cancelled', 'cancelled', 'booked']
  let seed = 42
  const r = (k: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * k) }
  const rows: string[] = []
  const out = ['CREATE TABLE rides (id INT PRIMARY KEY AUTO_INCREMENT, rider_id INT NOT NULL, city VARCHAR(20) NOT NULL, fare INT NOT NULL, status VARCHAR(12) NOT NULL, booked_at DATETIME NOT NULL, phone VARCHAR(12) NOT NULL);']
  const start = Date.UTC(2025, 0, 1)
  for (let i = 1; i <= n; i++) rows.push(`(${i},${1 + r(900)},'${cities[Math.min(7, Math.floor(r(80) * r(10) / 90))]}',${60 + r(840)},'${st[r(10)]}','${new Date(start + i * 5000000 + r(4000000)).toISOString().slice(0, 19).replace('T', ' ')}','9${String(800000000 + r(99999999)).slice(0, 9)}')`)
  for (let i = 0; i < n; i += 500) out.push('INSERT INTO rides VALUES ' + rows.slice(i, i + 500).join(',') + ';')
  return out.join('\n')
}

export const WORLDS = {
  college: { title: 'College', about: 'Departments, students, courses and marks', sql: college },
  shop: { title: 'Shop', about: 'Customers, products, orders and their items', sql: shop },
  league: { title: 'Cricket league', about: 'Teams, players, matches and innings', sql: league },
  bank: { title: 'Bank', about: 'Accounts and transfers between them', sql: bank },
  rides: { title: 'Rides', about: 'Six thousand taxi rides, big enough to feel an index', sql: '' },
  empty: { title: 'Empty', about: 'Nothing yet. Create your own tables', sql: '' },
} as const
export type WorldName = keyof typeof WORLDS
const cache = new Map<string, string>()
export function worldSql(name: WorldName): string { if (name !== 'rides') return WORLDS[name].sql; if (!cache.has(name)) cache.set(name, ridesSql()); return cache.get(name)! }
export function openWorld(name: WorldName, setup = ''): Database { return Database.load(worldSql(name) + '\n' + setup, name === 'empty' ? 'baori' : name) }
