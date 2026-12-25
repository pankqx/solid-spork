---
title: Rules for flexible data
db: mongo
world: blank
minutes: 8
blurb: No schema by default does not mean no schema ever.
---
Nothing stops this:

```js run
db.people.insertMany([
  { name: 'Asha', age: 21 },
  { nmae: 'Ravi', age: '22' }
])
db.people.find({ age: { $gt: 20 } })
```

Ravi is missing. His name has a typing mistake, and his age is text. MongoDB said nothing.

A **validator** adds rules to a collection:

```js run
db.createCollection('members', {
  validator: {
    $jsonSchema: {
      bsonType: 'object',
      required: ['name', 'age'],
      properties: {
        name: { bsonType: 'string', minLength: 2 },
        age: { bsonType: 'int', minimum: 16, maximum: 120 },
        plan: { enum: ['free', 'pro'] }
      }
    }
  }
})
db.members.insertOne({ name: 'Asha', age: 21, plan: 'pro' })
```

```js run error
db.members.insertOne({ nmae: 'Ravi', age: '22' })
```

The error lists what is wrong. Extra fields are still allowed, unless you add `additionalProperties: false`.

```predict
A validator is added to a collection that already holds a bad document. What happens to it?
---
db.t.insertOne({ _id: 1, n: 'text' })
db.runCommand({ collMod: 't', validator: { $jsonSchema: { properties: { n: { bsonType: 'int' } } } } })
db.t.countDocuments({})
---
- It is deleted
- 1 *value
- The command fails
---
Validators check only **new writes**. Old documents stay until something updates them. Clean up first, or set `validationLevel: 'moderate'` to leave old bad documents alone when they are updated.
```

In a Node project, **Mongoose** does a similar job inside the app, with friendlier messages. The validator in the database also covers every other program that writes to it. Many teams use both.

```task
Create a collection **rooms** with a `$jsonSchema` validator: documents are objects, **number** and **beds** are required, **number** is a `string`, and **beds** is an `int` from **1 to 6**. Then insert `{ number: 'A-101', beds: 2 }`.
--- starter
db.createCollection('rooms', { })
db.rooms.insertOne({ number: 'A-101', beds: 2 })
--- answer
db.createCollection('rooms', { validator: { $jsonSchema: { bsonType: 'object', required: ['number', 'beds'], properties: { number: { bsonType: 'string' }, beds: { bsonType: 'int', minimum: 1, maximum: 6 } } } } })
db.rooms.insertOne({ number: 'A-101', beds: 2 })
--- hint
Follow the shape of the `members` example.
```

```recall
How do you enforce a structure in a MongoDB collection?
---
Give the collection a validator, usually with $jsonSchema: required fields, types, ranges and allowed values.
```
```recall
Does adding a validator check the documents that are already there?
---
No, only inserts and updates from then on.
```
