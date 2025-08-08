// server2.js - Updated version
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const pool = require('./db');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');

const app = express();

// Configuration
const PORT = process.env.SERVER2_PORT || 5002;
const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:5500', 
  'http://localhost:5500'
];

// Session validation middleware
const validateSession = (req, res, next) => {
  if (!req.body.sessionId || !/^[0-9a-f-]{36}$/.test(req.body.sessionId)) {
    return res.status(400).json({ message: "Invalid session ID format" });
  }
  next();
};

// Rate limiting
const activityLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: "Too many activity requests"
});

// Configure storage for uploaded files
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, 'public', 'uploads');
    fs.mkdir(uploadDir, { recursive: true }, (err) => {
      if (err) {
        console.error("Error creating upload directory:", err);
        return cb(err);
      }
      cb(null, uploadDir);
    });
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, req.user?.userId + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ 
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  }
});

// Middleware
// In server2.js, update the CORS configuration:
app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Cache-Control", "Pragma", "Expires"],
  credentials: true,
  exposedHeaders: ["Content-Length", "X-Foo", "X-Bar"]
}));


app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true }));

// Serve static files from public directory
app.use('/uploads', express.static(path.join(__dirname, 'public', 'uploads')));

// Authentication middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ message: "No token provided" });

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ message: "Invalid or expired token" });
    req.user = user;
    next();
  });
};

// Health check
app.get('/api/health', async (req, res) => {
  try {
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
    res.json({ status: 'healthy', server: 'server2' });
  } catch (error) {
    res.status(500).json({ status: 'unhealthy', error: 'DB connection failed' });
  }
});

// Get user profile with avatar
app.get('/api/v2/user/profile', authenticateToken, async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    
    // Get user info with avatar
    const [userRows] = await connection.query(
      "SELECT id, email, name, phone, avatar FROM users WHERE id = ?",
      [req.user.userId]
    );
    
    if (userRows.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }

    const user = userRows[0];
    
    res.status(200).json({
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      avatar: user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.name || user.email.split('@')[0])}&background=random`
    });
  } catch (error) {
    console.error("User profile error:", error);
    res.status(500).json({ message: "Failed to fetch user profile" });
  } finally {
    if (connection) await connection.release();
  }
});

// Update user avatar
// Update user avatar endpoint in server2.js
app.post('/api/v2/user/avatar', authenticateToken, upload.single('avatar'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "No file uploaded" });
  }

  // Construct the full URL for the avatar
  const avatarPath = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
  
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.query(
      "UPDATE users SET avatar = ? WHERE id = ?",
      [avatarPath, req.user.userId]
    );
    
    res.status(200).json({ 
      message: "Avatar updated successfully",
      avatar: avatarPath
    });
  } catch (error) {
    console.error("Avatar update error:", error);
    
    // Clean up the uploaded file if DB update failed
    if (req.file) {
      fs.unlink(req.file.path, (err) => {
        if (err) console.error("Failed to delete uploaded file:", err);
      });
    }
    
    res.status(500).json({ message: "Failed to update avatar" });
  } finally {
    if (connection) await connection.release();
  }
});

// Activity Tracking Endpoints
// In server2.js, update the /api/activity/end endpoint
app.post("/api/activity/end", authenticateToken, async (req, res) => {
    // 1. Basic validation
    if (!req.body) {
        return res.status(400).json({ message: "Request body is required" });
    }

    const { sessionId } = req.body;
    const { userId } = req.user;

    // 2. Handle missing sessionId by finding active session
    if (!sessionId) {
        let connection;
        try {
            connection = await pool.getConnection();
            const [activeSessions] = await connection.query(
                `SELECT id FROM user_activity 
                 WHERE user_id = ? AND end_time IS NULL
                 ORDER BY start_time DESC LIMIT 1`,
                [userId]
            );

            if (activeSessions.length === 0) {
                return res.status(200).json({ message: "No active session found" });
            }

            // End the found session
            await connection.query(
                `UPDATE user_activity
                SET end_time = CURRENT_TIMESTAMP,
                    duration_seconds = GREATEST(0, TIMESTAMPDIFF(SECOND, start_time, CURRENT_TIMESTAMP)),
                    last_active = CURRENT_TIMESTAMP
                WHERE id = ? AND user_id = ? AND start_time <= CURRENT_TIMESTAMP`,  // Ensure start_time is before end
                [sessionId, userId]
              );
              
            return res.status(200).json({ 
                message: "Session ended",
                sessionId: activeSessions[0].id 
            });
        } catch (error) {
            console.error("Error ending session:", error);
            return res.status(500).json({ message: "Failed to end session" });
        } finally {
            if (connection) await connection.release();
        }
    }

    // 3. Handle with provided sessionId
    let connection;
    try {
        connection = await pool.getConnection();
        const [result] = await connection.query(
            `UPDATE user_activity
            SET end_time = CURRENT_TIMESTAMP,
                duration_seconds = GREATEST(0, TIMESTAMPDIFF(SECOND, start_time, CURRENT_TIMESTAMP)),
                last_active = CURRENT_TIMESTAMP
            WHERE id = ? AND user_id = ? AND start_time <= CURRENT_TIMESTAMP`,  // Ensure start_time is before end
            [sessionId, userId]
          );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Session not found" });
        }

        res.status(200).json({ message: "Session ended successfully" });
    } catch (error) {
        console.error("Error ending session:", error);
        res.status(500).json({ message: "Failed to end session" });
    } finally {
        if (connection) await connection.release();
    }
});

// Add this to server2.js with your other activity endpoints
app.post("/api/activity/start", authenticateToken, activityLimiter, async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();

        // 👇 Add session creation and reuse its id
        const [sessionResult] = await connection.query(
            `INSERT INTO user_sessions (user_id, session_token) VALUES (?, UUID())`,
            [req.user.userId]
        );
        const sessionId = sessionResult.insertId;

        // 🔧 INSERT user_activity WITH session_id
        const [result] = await connection.query(
            `INSERT INTO user_activity 
             (user_id, session_id, start_time, last_active) 
             VALUES (?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())`,
            [req.user.userId, sessionId]
        );

        res.status(200).json({ 
            sessionId: result.insertId 
        });
    } catch (error) {
        console.error("Activity start error:", error);
        res.status(500).json({ message: "Failed to start activity tracking" });
    } finally {
        if (connection) await connection.release();
    }
});

// Activity heartbeat
app.post("/api/activity/heartbeat", authenticateToken, async (req, res) => {
    const { sessionId } = req.body;
    let connection;
    try {
        connection = await pool.getConnection();
        
        // Update the session to keep it active
        await connection.query(
            `UPDATE user_activity 
             SET last_active = CURRENT_TIMESTAMP
             WHERE id = ? AND user_id = ?`,
            [sessionId, req.user.userId]
        );
        
        res.status(200).json({ message: "Heartbeat received" });
    } catch (error) {
        console.error("Activity heartbeat error:", error);
        res.status(500).json({ message: "Failed to update activity" });
    } finally {
        if (connection) await connection.release();
    }
});

// Get today's activity data
app.get("/api/activity/today", authenticateToken, async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();

        // Clean up stale sessions (Step 1)
        await connection.query(
          `UPDATE user_activity 
          SET end_time = last_active, 
              duration_seconds = TIMESTAMPDIFF(SECOND, start_time, last_active)
          WHERE user_id = ? AND end_time IS NULL 
          AND last_active < DATE_SUB(NOW(), INTERVAL 5 MINUTE)`,
          [req.user.userId]
        );

        // Get total time today (considering active sessions too)
        const [totalResult] = await connection.query(
          `SELECT LEAST(SUM(
              GREATEST(0,  -- Ensure no negative values
                CASE 
                  WHEN end_time IS NULL AND last_active >= DATE_SUB(NOW(), INTERVAL 5 MINUTE) THEN 
                    TIMESTAMPDIFF(SECOND, start_time, IFNULL(last_active, CURRENT_TIMESTAMP))
                  WHEN end_time IS NULL THEN 0
                  WHEN duration_seconds > 3600 THEN 3600 
                  ELSE duration_seconds 
                END
              )
          ), 86400) as totalSeconds
          FROM user_activity
          WHERE user_id = ? AND DATE(start_time) = CURDATE()`,
          [req.user.userId]
        );

        const totalSeconds = totalResult[0].totalSeconds || 0;

        // Get hourly breakdown (each hour capped at 3600s)
        const [hourlyResult] = await connection.query(
            `SELECT 
                HOUR(start_time) as hour,
                LEAST(SUM(
                    CASE
                        WHEN end_time IS NULL THEN TIMESTAMPDIFF(SECOND, start_time, IFNULL(last_active, CURRENT_TIMESTAMP))
                        ELSE duration_seconds
                    END
                ), 3600) as seconds
             FROM user_activity
             WHERE user_id = ? AND DATE(start_time) = CURDATE()
             GROUP BY HOUR(start_time)
             ORDER BY hour`,
            [req.user.userId]
        );

        // Create a full 24-hour array with missing hours set to 0
        const completeHourlyData = Array.from({ length: 24 }, (_, i) => {
            const found = hourlyResult.find(h => h.hour === i);
            return {
                hour: i,
                seconds: found ? Math.min(found.seconds, 3600) : 0
            };
        });

        res.status(200).json({
            totalSeconds,
            hourlyData: completeHourlyData
        });
    } catch (error) {
        console.error("Activity data error:", error);
        res.status(500).json({ message: "Failed to get activity data" });
    } finally {
        if (connection) await connection.release();
    }
});

// Get activity data for a specific date
app.get("/api/activity/date/:date", authenticateToken, async (req, res) => {
    const { date } = req.params;
    let connection;
    try {
        connection = await pool.getConnection();

        // Validate date format
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return res.status(400).json({ message: "Invalid date format. Use YYYY-MM-DD" });
        }

        // Get total time for the date
        const [totalResult] = await connection.query(
            `SELECT LEAST(SUM(
                CASE 
                    WHEN end_time IS NULL THEN TIMESTAMPDIFF(SECOND, start_time, IFNULL(last_active, CURRENT_TIMESTAMP))
                    WHEN duration_seconds > 3600 THEN 3600 
                    ELSE duration_seconds 
                END
            ), 86400) as totalSeconds
            FROM user_activity
            WHERE user_id = ? AND DATE(start_time) = ?`,
            [req.user.userId, date]
        );

        const totalSeconds = totalResult[0].totalSeconds || 0;

        // Get hourly breakdown
        const [hourlyResult] = await connection.query(
            `SELECT 
                HOUR(start_time) as hour,
                LEAST(SUM(
                    CASE
                        WHEN end_time IS NULL THEN TIMESTAMPDIFF(SECOND, start_time, IFNULL(last_active, CURRENT_TIMESTAMP))
                        ELSE duration_seconds
                    END
                ), 3600) as seconds
             FROM user_activity
             WHERE user_id = ? AND DATE(start_time) = ?
             GROUP BY HOUR(start_time)
             ORDER BY hour`,
            [req.user.userId, date]
        );

        // Create a full 24-hour array with missing hours set to 0
        const completeHourlyData = Array.from({ length: 24 }, (_, i) => {
            const found = hourlyResult.find(h => h.hour === i);
            return {
                hour: i,
                seconds: found ? Math.min(found.seconds, 3600) : 0
            };
        });

        res.status(200).json({
            totalSeconds,
            hourlyData: completeHourlyData,
            date
        });
    } catch (error) {
        console.error("Activity data by date error:", error);
        res.status(500).json({ message: "Failed to get activity data" });
    } finally {
        if (connection) await connection.release();
    }
});

// Get available dates with activity data
app.get("/api/activity/dates", authenticateToken, async (req, res) => {
    let connection;
    try {
        connection = await pool.getConnection();
        
        const [dates] = await connection.query(
            `SELECT DISTINCT DATE(start_time) as date 
             FROM user_activity 
             WHERE user_id = ?
             ORDER BY date DESC`,
            [req.user.userId]
        );
        
        res.status(200).json(dates.map(d => d.date));
    } catch (error) {
        console.error("Activity dates error:", error);
        res.status(500).json({ message: "Failed to get activity dates" });
    } finally {
        if (connection) await connection.release();
    }
});

// Get active session
// Updated active session endpoint
app.get("/api/activity/active-session", authenticateToken, async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    const [sessions] = await connection.query(
      `SELECT id FROM user_activity 
       WHERE user_id = ? AND end_time IS NULL
       AND last_active >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 MINUTE)
       ORDER BY start_time DESC LIMIT 1`,
      [req.user.userId]
    );
    res.status(200).json({ 
      sessionId: sessions[0]?.id || null,
      serverTime: new Date().toISOString() // For client sync
    });
  } catch (error) {
    console.error("Active session error:", error);
    res.status(200).json({ sessionId: null }); // Never fail
  } finally {
    if (connection) connection.release();
  }
});

// Job Post Endpoints

// Create job post
app.post("/api/jobs", authenticateToken, upload.single('company_logo'), async (req, res) => {
  const {
    jobTitle,
    companyName,
    skills,
    experience,
    jobLink,
    location,
    workSite, // This should be a JSON string
    jobDescription,
    lastDate
  } = req.body;

  try {
    // Validate required fields
    if (!jobTitle || !companyName || !skills || !experience || !jobLink || !location || !workSite || !jobDescription || !lastDate) {
      return res.status(400).json({ message: "All fields are required" });
    }

    // Parse workSite from JSON string to array
    let workSiteArray;
    try {
      workSiteArray = JSON.parse(workSite);
      if (!Array.isArray(workSiteArray)) {
        throw new Error("workSite must be an array");
      }
    } catch (e) {
      return res.status(400).json({ message: "Invalid workSite format" });
    }

    // Process company logo if uploaded
    let companyLogoPath = null;
    if (req.file) {
      companyLogoPath = '/uploads/' + req.file.filename;
    }

    // Insert job post into database
    const connection = await pool.getConnection();
    const [result] = await connection.query(
      `INSERT INTO job_posts 
       (user_id, job_title, company_name, company_logo, skills, experience, 
        job_link, location, work_site, job_description, last_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.userId,
        jobTitle,
        companyName,
        companyLogoPath,
        JSON.stringify(skills.split(',').map(skill => skill.trim())),
        experience,
        jobLink,
        location,
        workSiteArray.join(', '), // Now properly joining an array
        jobDescription,
        lastDate
      ]
    );

    connection.release();

    res.status(201).json({ 
      message: "Job post created successfully",
      jobId: result.insertId
    });
  } catch (error) {
    console.error("Job post creation error:", error);
    res.status(500).json({ message: "Failed to create job post" });
  }
});


// Get all job posts
// Update the /api/jobs endpoint in server2.js
app.get("/api/jobs", authenticateToken, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 9;
    const offset = (page - 1) * limit;

    // Extract filters from query params
    const { company, jobTitle, skills, location, postedTime } = req.query;
    
    const connection = await pool.getConnection();
    
    // Base query
    let query = `
      SELECT 
        jp.*,
        u.id as user_id,
        u.name as user_name,
        u.avatar as user_avatar
      FROM job_posts jp
      JOIN users u ON jp.user_id = u.id
      WHERE jp.is_deleted = false
    `;
    
    // Add filters
    const params = [];
    
    if (company) {
      query += ` AND jp.company_name LIKE ?`;
      params.push(`%${company}%`);
    }
    
    if (jobTitle) {
      query += ` AND jp.job_title LIKE ?`;
      params.push(`%${jobTitle}%`);
    }
    
    if (skills) {
      query += ` AND JSON_CONTAINS(jp.skills, ?)`;
      params.push(JSON.stringify([skills]));
    }
    
    if (location) {
      query += ` AND jp.location LIKE ?`;
      params.push(`%${location}%`);
    }
    
    if (postedTime) {
      // Handle different postedTime values
      let timeCondition = '';
      if (postedTime.startsWith('year-')) {
        const year = postedTime.split('-')[1];
        timeCondition = ` AND YEAR(jp.created_at) = ?`;
        params.push(year);
      } else {
        const dateMap = {
          day: 'INTERVAL 1 DAY',
          week: 'INTERVAL 1 WEEK',
          month: 'INTERVAL 1 MONTH',
          year: 'INTERVAL 1 YEAR'
        };
        if (dateMap[postedTime]) {
          timeCondition = ` AND jp.created_at >= DATE_SUB(NOW(), ${dateMap[postedTime]})`;
        }
      }
      query += timeCondition;
    }
    
    // Order and pagination
    query += ` ORDER BY jp.created_at DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);
    
    // Get filtered jobs
    const [jobs] = await connection.query(query, params);
    
    // Get total count with same filters
    let countQuery = `
      SELECT COUNT(*) as total 
      FROM job_posts jp
      WHERE jp.is_deleted = false
    `;
    
    const countParams = [];
    
    if (company) {
      countQuery += ` AND jp.company_name LIKE ?`;
      countParams.push(`%${company}%`);
    }
    
    if (jobTitle) {
      countQuery += ` AND jp.job_title LIKE ?`;
      countParams.push(`%${jobTitle}%`);
    }
    
    if (skills) {
      countQuery += ` AND JSON_CONTAINS(jp.skills, ?)`;
      countParams.push(JSON.stringify([skills]));
    }
    
    if (location) {
      countQuery += ` AND jp.location LIKE ?`;
      countParams.push(`%${location}%`);
    }
    
    if (postedTime) {
      // Handle different postedTime values for count query
      let timeCondition = '';
      if (postedTime.startsWith('year-')) {
        const year = postedTime.split('-')[1];
        timeCondition = ` AND YEAR(jp.created_at) = ?`;
        countParams.push(year);
      } else {
        const dateMap = {
          day: 'INTERVAL 1 DAY',
          week: 'INTERVAL 1 WEEK',
          month: 'INTERVAL 1 MONTH',
          year: 'INTERVAL 1 YEAR'
        };
        if (dateMap[postedTime]) {
          timeCondition = ` AND jp.created_at >= DATE_SUB(NOW(), ${dateMap[postedTime]})`;
        }
      }
      countQuery += timeCondition;
    }
    
    const [totalCount] = await connection.query(countQuery, countParams);
    
    connection.release();

    // Format the response
    const formattedJobs = jobs.map(job => ({
      id: job.id,
      jobTitle: job.job_title,
      companyName: job.company_name,
      companyLogo: job.company_logo,
      skills: JSON.parse(job.skills),
      experience: job.experience,
      jobLink: job.job_link,
      location: job.location,
      workSite: job.work_site,
      jobDescription: job.job_description,
      lastDate: job.last_date,
      createdAt: job.created_at,
      postedBy: {
        id: job.user_id,
        name: job.user_name,
        avatar: job.user_avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(job.user_name || 'U')}&background=random`
      },
      canDelete: job.user_id === req.user.userId
    }));

    res.status(200).json({
      jobs: formattedJobs,
      total: totalCount[0].total,
      page,
      totalPages: Math.ceil(totalCount[0].total / limit)
    });
  } catch (error) {
    console.error("Get jobs error:", error);
    res.status(500).json({ message: "Failed to get job posts" });
  }
});


// Delete job post (soft delete)
app.delete("/api/jobs/:id", authenticateToken, async (req, res) => {
  try {
    const connection = await pool.getConnection();
    
    // First verify the post belongs to the user
    const [job] = await connection.query(
      `SELECT user_id FROM job_posts WHERE id = ?`,
      [req.params.id]
    );
    
    if (job.length === 0) {
      connection.release();
      return res.status(404).json({ message: "Job post not found" });
    }
    
    if (job[0].user_id !== req.user.userId) {
      connection.release();
      return res.status(403).json({ message: "You can only delete your own posts" });
    }
    
    // Soft delete the post
    await connection.query(
      `UPDATE job_posts SET is_deleted = true WHERE id = ?`,
      [req.params.id]
    );
    
    connection.release();
    res.status(200).json({ message: "Job post deleted" });
  } catch (error) {
    console.error("Delete job error:", error);
    res.status(500).json({ message: "Failed to delete job post" });
  }
});

// Get job posts by a specific user
app.get("/api/jobs/user/:userId", authenticateToken, async (req, res) => {
  try {
    const connection = await pool.getConnection();
    
    const [jobs] = await connection.query(`
      SELECT 
        jp.*,
        u.id as user_id,
        u.name as user_name,
        u.avatar as user_avatar
      FROM job_posts jp
      JOIN users u ON jp.user_id = u.id
      WHERE jp.user_id = ?
      ORDER BY jp.created_at DESC
    `, [req.params.userId]);
    
    connection.release();

    const formattedJobs = jobs.map(job => ({
      id: job.id,
      jobTitle: job.job_title,
      companyName: job.company_name,
      companyLogo: job.company_logo,
      skills: JSON.parse(job.skills),
      experience: job.experience,
      jobLink: job.job_link,
      location: job.location,
      workSite: job.work_site,
      jobDescription: job.job_description,
      lastDate: job.last_date,
      createdAt: job.created_at,
      postedBy: {
        id: job.user_id,
        name: job.user_name,
        avatar: job.user_avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(job.user_name || 'U')}&background=random`
      }
    }));

    res.status(200).json(formattedJobs);
  } catch (error) {
    console.error("Get user jobs error:", error);
    res.status(500).json({ message: "Failed to get user's job posts" });
  }
});

// Get paginated job posts
app.get("/api/jobs", authenticateToken, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 9;
    const offset = (page - 1) * limit;

    const connection = await pool.getConnection();
    
    // Get total count of job posts
    const [totalCount] = await connection.query(
      "SELECT COUNT(*) as total FROM job_posts WHERE is_deleted = false"
    );
    
    // Get paginated job posts with user info
    const [jobs] = await connection.query(`
      SELECT 
        jp.*,
        u.id as user_id,
        u.name as user_name,
        u.avatar as user_avatar
      FROM job_posts jp
      JOIN users u ON jp.user_id = u.id
      WHERE jp.is_deleted = false
      ORDER BY jp.created_at DESC
      LIMIT ? OFFSET ?
    `, [limit, offset]);
    
    connection.release();

    // Format the response
    const formattedJobs = jobs.map(job => ({
      id: job.id,
      jobTitle: job.job_title,
      companyName: job.company_name,
      companyLogo: job.company_logo,
      skills: JSON.parse(job.skills),
      experience: job.experience,
      jobLink: job.job_link,
      location: job.location,
      workSite: job.work_site,
      jobDescription: job.job_description,
      lastDate: job.last_date,
      createdAt: job.created_at,
      postedBy: {
        id: job.user_id,
        name: job.user_name,
        avatar: job.user_avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(job.user_name || 'U')}&background=random`
      },
      canDelete: job.user_id === req.user.userId
    }));

    res.status(200).json({
      jobs: formattedJobs,
      total: totalCount[0].total,
      page,
      totalPages: Math.ceil(totalCount[0].total / limit)
    });
  } catch (error) {
    console.error("Get jobs error:", error);
    res.status(500).json({ message: "Failed to get job posts" });
  }
});

// Delete job post (soft delete)
app.delete("/api/jobs/:id", authenticateToken, async (req, res) => {
  try {
    const connection = await pool.getConnection();
    
    // First verify the post belongs to the user
    const [job] = await connection.query(
      `SELECT user_id FROM job_posts WHERE id = ?`,
      [req.params.id]
    );
    
    if (job.length === 0) {
      connection.release();
      return res.status(404).json({ message: "Job post not found" });
    }
    
    if (job[0].user_id !== req.user.userId) {
      connection.release();
      return res.status(403).json({ message: "You can only delete your own posts" });
    }
    
    // Soft delete the post
    await connection.query(
      `UPDATE job_posts SET is_deleted = true WHERE id = ?`,
      [req.params.id]
    );
    
    connection.release();
    res.status(200).json({ message: "Job post deleted" });
  } catch (error) {
    console.error("Delete job error:", error);
    res.status(500).json({ message: "Failed to delete job post" });
  }
});

app.get("/api/jobs/companies", authenticateToken, async (req, res) => {
  try {
    const { search } = req.query;
    const connection = await pool.getConnection();
    
    let query = `
      SELECT DISTINCT company_name as companyName, company_logo as companyLogo 
      FROM job_posts 
      WHERE is_deleted = false
    `;
    
    if (search) {
      query += ` AND company_name LIKE ?`;
    }
    
    query += ` ORDER BY company_name`;
    
    const [companies] = await connection.query(
      query,
      search ? [`%${search}%`] : []
    );
    
    connection.release();
    res.status(200).json(companies);
  } catch (error) {
    console.error("Error fetching companies:", error);
    res.status(500).json({ message: "Failed to fetch companies" });
  }
});

// Get unique job titles
app.get("/api/jobs/titles", authenticateToken, async (req, res) => {
  try {
    const { search } = req.query;
    const connection = await pool.getConnection();
    
    let query = `
      SELECT DISTINCT job_title as title 
      FROM job_posts 
      WHERE is_deleted = false
    `;
    
    if (search) {
      query += ` AND job_title LIKE ?`;
    }
    
    query += ` ORDER BY job_title`;
    
    const [titles] = await connection.query(
      query,
      search ? [`%${search}%`] : []
    );
    
    connection.release();
    res.status(200).json(titles.map(t => t.title));
  } catch (error) {
    console.error("Error fetching job titles:", error);
    res.status(500).json({ message: "Failed to fetch job titles" });
  }
});

// Search skills
app.get("/api/jobs/skills", authenticateToken, async (req, res) => {
  try {
    const { search } = req.query;
    const connection = await pool.getConnection();
    const [skillsResult] = await connection.query(`
      SELECT skills FROM job_posts WHERE is_deleted = false
    `);
    connection.release();
    
    // Extract all skills from all posts
    const allSkills = new Set();
    skillsResult.forEach(row => {
      try {
        const skills = JSON.parse(row.skills);
        if (Array.isArray(skills)) {
          skills.forEach(skill => {
            if (!search || skill.toLowerCase().includes(search.toLowerCase())) {
              allSkills.add(skill);
            }
          });
        }
      } catch (e) {
        console.error("Error parsing skills:", e);
      }
    });
    
    res.status(200).json(Array.from(allSkills).sort());
  } catch (error) {
    console.error("Error fetching skills:", error);
    res.status(500).json({ message: "Failed to fetch skills" });
  }
});

// Search locations
app.get("/api/jobs/locations", authenticateToken, async (req, res) => {
  try {
    const { search } = req.query;
    const connection = await pool.getConnection();
    
    let query = `
      SELECT DISTINCT location 
      FROM job_posts 
      WHERE is_deleted = false
    `;
    
    if (search) {
      query += ` AND location LIKE ?`;
    }
    
    query += ` ORDER BY location`;
    
    const [locations] = await connection.query(
      query,
      search ? [`%${search}%`] : []
    );
    
    connection.release();
    res.status(200).json(locations.map(l => l.location));
  } catch (error) {
    console.error("Error fetching locations:", error);
    res.status(500).json({ message: "Failed to fetch locations" });
  }
});

// Error Handling Middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ 
    message: 'Internal server error',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ 
    message: "Endpoint not found",
    availableEndpoints: [
      "GET /api/health",
      "GET /api/user/profile",
      "POST /api/user/avatar",
      "POST /api/activity/start",
      "POST /api/activity/end",
      "POST /api/activity/heartbeat",
      "GET /api/activity/today",
      "GET /api/activity/date/:date",
      "GET /api/activity/dates",
      "GET /api/activity/active-session"
    ]
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server2 running on http://localhost:${PORT}`);
});