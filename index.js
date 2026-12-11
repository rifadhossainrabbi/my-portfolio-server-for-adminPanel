const express = require('express');
const cors = require('cors');
const app = express();
const port = 5000;

require('dotenv').config();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

app.get('/', (req, res) => {
  res.send('Hello World!');
});

const uri = process.env.MONGODB_URI;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();

    const database = client.db('portfolio_db');
    const porjectsCollection = database.collection('projects');
    const settingsCollection = database.collection('settings');

    // Site settings (Hero image & Resume PDF)
    app.get('/settings', async (req, res) => {
      try {
        const doc = await settingsCollection.findOne(
          { key: 'site_profile' },
          { projection: { resumeBase64: 0, heroImageBase64: 0 } },
        );
        res.send({
          heroImageUrl: doc?.heroImageUrl || null,
          hasCustomHeroImage: Boolean(
            doc?.hasCustomHeroImage || doc?.heroImageUrl,
          ),
          heroImageUpdatedAt: doc?.heroImageUpdatedAt || null,
          hasCustomResume: Boolean(doc?.hasCustomResume),
          resumeFileName: doc?.resumeFileName || null,
          resumeUpdatedAt: doc?.resumeUpdatedAt || null,
        });
      } catch (error) {
        res.status(500).send({ message: 'Failed to load settings' });
      }
    });

    app.patch('/settings', async (req, res) => {
      try {
        const updateSet = {};
        const updateUnset = {};

        if (Object.prototype.hasOwnProperty.call(req.body, 'heroImageUrl')) {
          if (req.body.heroImageUrl) {
            updateSet.heroImageUrl = req.body.heroImageUrl;
            updateSet.hasCustomHeroImage = true;
            updateSet.heroImageUpdatedAt = Date.now();
            updateUnset.heroImageBase64 = '';
            updateUnset.heroImageMimeType = '';
          } else {
            updateUnset.heroImageUrl = '';
            updateUnset.heroImageBase64 = '';
            updateUnset.heroImageMimeType = '';
            updateUnset.heroImageUpdatedAt = '';
            updateSet.hasCustomHeroImage = false;
          }
        } else if (req.body.heroImageBase64) {
          updateSet.heroImageBase64 = req.body.heroImageBase64;
          updateSet.heroImageMimeType =
            req.body.heroImageMimeType || 'image/png';
          updateSet.hasCustomHeroImage = true;
          updateSet.heroImageUpdatedAt = Date.now();
          updateUnset.heroImageUrl = '';
        }

        if (req.body.resetResume) {
          updateUnset.resumeBase64 = '';
          updateUnset.resumeFileName = '';
          updateUnset.resumeMimeType = '';
          updateUnset.resumeUpdatedAt = '';
          updateSet.hasCustomResume = false;
        } else if (req.body.resumeBase64) {
          updateSet.resumeBase64 = req.body.resumeBase64;
          updateSet.resumeFileName = req.body.resumeFileName || 'resume.pdf';
          updateSet.resumeMimeType =
            req.body.resumeMimeType || 'application/pdf';
          updateSet.resumeUpdatedAt = Date.now();
          updateSet.hasCustomResume = true;
        }

        const updateQuery = {};
        if (Object.keys(updateSet).length > 0) updateQuery.$set = updateSet;
        if (Object.keys(updateUnset).length > 0) updateQuery.$unset = updateUnset;

        if (Object.keys(updateQuery).length === 0) {
          return res.status(400).send({ message: 'No valid settings fields provided' });
        }

        const result = await settingsCollection.updateOne(
          { key: 'site_profile' },
          updateQuery,
          { upsert: true },
        );
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Failed to update settings' });
      }
    });

    app.get('/hero-image', async (req, res) => {
      try {
        const doc = await settingsCollection.findOne({ key: 'site_profile' });
        if (!doc || !doc.heroImageBase64) {
          return res.status(404).send({ message: 'No custom hero image uploaded' });
        }
        const imgBuffer = Buffer.from(doc.heroImageBase64, 'base64');
        res.setHeader('Content-Type', doc.heroImageMimeType || 'image/png');
        res.setHeader('Cache-Control', 'no-store');
        res.send(imgBuffer);
      } catch (error) {
        res.status(500).send({ message: 'Failed to load hero image' });
      }
    });

    app.get('/resume', async (req, res) => {
      try {
        const doc = await settingsCollection.findOne({ key: 'site_profile' });
        if (!doc || !doc.resumeBase64) {
          return res.status(404).send({ message: 'No custom resume uploaded' });
        }
        const pdfBuffer = Buffer.from(doc.resumeBase64, 'base64');
        const safeFileName = (doc.resumeFileName || 'resume.pdf').replace(
          /[^a-zA-Z0-9._-]/g,
          '_',
        );
        res.setHeader('Content-Type', doc.resumeMimeType || 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `inline; filename="${safeFileName}"`,
        );
        res.setHeader('Cache-Control', 'no-store');
        res.send(pdfBuffer);
      } catch (error) {
        res.status(500).send({ message: 'Failed to load resume' });
      }
    });

    // ১. সব প্রজেক্ট নিয়ে আসার রুট
    app.get('/projects', async (req, res) => {
      const result = await porjectsCollection.find().toArray();
      res.send(result);
    });

    //project post or add
    app.post('/projects', async (req, res) => {
      const projects = req.body;
      const result = await porjectsCollection.insertOne(projects);
      res.send(result);
    });

    // আপনার run() ফাংশনের ভেতরে ডিলিট রুটের পাশে এটি বসান
    app.patch('/projects/:id', async (req, res) => {
      try {
        const id = req.params.id;
        const filter = { _id: new ObjectId(id) };
        const updatedDoc = {
          $set: {
            title: req.body.title,
            techStack: req.body.techStack,
            githubUrl: req.body.githubUrl,
            liveLink: req.body.liveLink,
            description: req.body.description,
            challenges: req.body.challenges,
            futurePlans: req.body.futurePlans,
            imageUrl: req.body.imageUrl,
            isPublic: req.body.isPublic,
          },
        };
        const result = await porjectsCollection.updateOne(filter, updatedDoc);
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: 'Update failed' });
      }
    });

    app.delete('/projects/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) }; // আইডি দিয়ে ফিল্টার তৈরি
      const result = await porjectsCollection.deleteOne(query);
      res.send(result);
    });

    // Send a ping to confirm a successful connection
    await client.db('admin').command({ ping: 1 });
    console.log(
      'Pinged your deployment. You successfully connected to MongoDB!',
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
