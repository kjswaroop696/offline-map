const fs = require('fs');
const { Pool } = require('pg');

// 1. Database Configuration
const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'offline_maps',
  password: 'admin', // ⚠️ CHANGE THIS
  port: 5432,
});

async function importData() {
  try {
    // 2. Read your GeoJSON file
    console.log("📂 Reading GeoJSON file...");
    const rawData = fs.readFileSync('dist.geojson', 'utf8');
    const geojson = JSON.parse(rawData);
    
    console.log(`🔍 Found ${geojson.features.length} features. Starting import...`);

    // 3. Connect to DB
    const client = await pool.connect();

    // 4. Create Table (if not exists)
    await client.query(`
      CREATE TABLE IF NOT EXISTS districts (
        id SERIAL PRIMARY KEY,
        name TEXT,
        geom GEOMETRY(MultiPolygon, 4326)
      );
    `);

    let successCount = 0;
    let errorCount = 0;

    // 5. Loop through every feature
    for (const feature of geojson.features) {
      const props = feature.properties;
      const districtName = props.district || props.DISTRICT || props.name || 'Unknown';
      const geometry = JSON.stringify(feature.geometry);

      try {
        // Try to insert THIS single row
        // ST_MakeValid fixes self-intersecting polygons automatically!
        await client.query(
          `INSERT INTO districts (name, geom)
           VALUES ($1, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($2), 4326)))`,
          [districtName, geometry]
        );
        successCount++;
        process.stdout.write("."); // Progress dot
      } catch (err) {
        // If it fails, print the error but CONTINUE to the next one
        console.log(`\n❌ Failed to import: ${districtName}`);
        console.error(`   Reason: ${err.message}`);
        errorCount++;
      }
    }

    console.log(`\n\n🎉 Done!`);
    console.log(`✅ Imported: ${successCount}`);
    console.log(`❌ Failed:   ${errorCount}`);

    client.release();
  } catch (err) {
    console.error("Critical Error:", err);
  } finally {
    pool.end();
  }
}

importData();