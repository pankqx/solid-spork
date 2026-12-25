---
title: Putting both on your computer
db: none
minutes: 10
blurb: You do not need this for the course. You will want it for your own projects.
---
Everything here runs in the browser. When you start a project of your own, install the real thing.

## The easy way: Docker

If you have Docker, two lines give you both servers, and two more remove them without a trace.

```bash
docker run --name mysql -e MYSQL_ROOT_PASSWORD=change-me -p 3306:3306 -d mysql:8.4
docker run --name mongo -p 27017:27017 -d mongo:8
```

Then open a shell inside each:

```bash
docker exec -it mysql mysql -uroot -p
docker exec -it mongo mongosh
```

## On Ubuntu

```bash
sudo apt update
sudo apt install mysql-server
sudo systemctl status mysql
sudo mysql
```

MongoDB is not in Ubuntu's own list of packages. Follow the "Install on Ubuntu" page in the MongoDB manual, which adds their package source first.

## On Windows and macOS

Download the MySQL Installer (Windows) or the DMG (macOS) from dev.mysql.com, and MongoDB Community Server with MongoDB Compass from mongodb.com. Compass is a window for looking through collections; MySQL Workbench is the same idea for MySQL.

## First words in each shell

```sql
SHOW DATABASES;
CREATE DATABASE college;
USE college;
SHOW TABLES;
```

```js
show dbs
use college
show collections
```

```note
MongoDB creates a database the moment you put something in it. `use college` on its own creates nothing.
```

```trap
Never open port 3306 or 27017 to the internet. Unprotected databases are found by bots within hours, copied and wiped. Keep them on `localhost`, or behind a firewall with a strong password.
```

```quiz
You type `use shop` in mongosh and then `show dbs`, but `shop` is not listed. Why?
- The name is not allowed
- A database appears once it holds some data *
- You must restart the server
---
Insert one document and it shows up.
```

```recall
What are the default ports of MySQL and MongoDB?
---
MySQL listens on 3306, MongoDB on 27017.
```
```recall
Why is an unprotected database port on the internet dangerous?
---
Automated scanners find it within hours. They copy or delete the data, often leaving a ransom note. Bind to localhost, use a firewall and set strong passwords.
```
