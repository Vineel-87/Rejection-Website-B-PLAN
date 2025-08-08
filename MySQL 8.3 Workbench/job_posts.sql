CREATE DATABASE IF NOT EXISTS job_tracker 
DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE job_tracker;

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(255),
  phone VARCHAR(20),
  avatar TEXT,
  otp VARCHAR(6),
  otp_expiry DATETIME,
  is_verified BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email)
) ENGINE=InnoDB COMMENT 'User accounts table';


-- User profiles table
CREATE TABLE IF NOT EXISTS user_profiles (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id VARCHAR(36) NOT NULL,
  bio TEXT,
  dob DATE,
  gender VARCHAR(20),
  address TEXT,
  facebook VARCHAR(255),
  instagram VARCHAR(255),
  linkedin VARCHAR(255),
  telegram VARCHAR(255),
  snapchat VARCHAR(255),
  github VARCHAR(255),
  portfolio VARCHAR(255),
  background_image TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY (user_id)
) ENGINE=InnoDB COMMENT 'Extended user profile data';

-- Profile views tracking table
CREATE TABLE IF NOT EXISTS profile_views (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  viewer_id VARCHAR(36) NOT NULL,
  viewed_id VARCHAR(36) NOT NULL,
  view_count INT DEFAULT 1,
  last_viewed TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (viewer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (viewed_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_view (viewer_id, viewed_id),
  INDEX idx_viewed (viewed_id),
  INDEX idx_viewer (viewer_id),
  INDEX idx_last_viewed (last_viewed)
) ENGINE=InnoDB COMMENT 'Tracks profile views between users';

-- User sessions table for tracking login/logout
CREATE TABLE IF NOT EXISTS user_sessions (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id VARCHAR(36) NOT NULL,
  session_token VARCHAR(64) NOT NULL,
  login_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  logout_time TIMESTAMP NULL,
  last_activity TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user (user_id),
  INDEX idx_login (login_time),
  INDEX idx_last_activity (last_activity),
  INDEX idx_session_token (session_token)
) ENGINE=InnoDB COMMENT 'User login sessions tracking';

-- User activity tracking table
CREATE TABLE user_activity (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id VARCHAR(36) NOT NULL,
  session_id VARCHAR(36) NOT NULL,
  start_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  end_time TIMESTAMP NULL,
  last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  duration_seconds INT DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (session_id) REFERENCES user_sessions(id) ON DELETE CASCADE,
  INDEX idx_user (user_id),
  INDEX idx_session (session_id),
  INDEX idx_last_active (last_active),
  INDEX idx_start_time (start_time)
) ENGINE=InnoDB COMMENT 'User activity tracking table';

-- Job posts table
CREATE TABLE IF NOT EXISTS job_posts (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id VARCHAR(36) NOT NULL,
  job_title VARCHAR(255) NOT NULL,
  company_name VARCHAR(255) NOT NULL,
  company_logo TEXT,
  skills TEXT NOT NULL,
  experience VARCHAR(100) NOT NULL,
  job_link VARCHAR(255) NOT NULL,
  location VARCHAR(255) NOT NULL,
  work_site VARCHAR(100) NOT NULL,
  job_description TEXT NOT NULL,
  last_date VARCHAR(100) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user (user_id),
  INDEX idx_created (created_at)
) ENGINE=InnoDB COMMENT 'Job posts table';

-- Add this to your job_posts.sql file
CREATE TABLE IF NOT EXISTS friends (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id VARCHAR(36) NOT NULL,
  friend_id VARCHAR(36) NOT NULL,
  status ENUM('pending', 'accepted', 'declined') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (friend_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_friendship (user_id, friend_id),
  INDEX idx_user (user_id),
  INDEX idx_friend (friend_id),
  INDEX idx_status (status)
) ENGINE=InnoDB COMMENT 'Friends relationships table';

-- Also add these tables that are referenced in your code:
CREATE TABLE IF NOT EXISTS favorites (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id VARCHAR(36) NOT NULL,
  favorite_user_id VARCHAR(36) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (favorite_user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_favorite (user_id, favorite_user_id),
  INDEX idx_user (user_id),
  INDEX idx_favorite (favorite_user_id)
) ENGINE=InnoDB COMMENT 'User favorites table';

CREATE TABLE IF NOT EXISTS bookmarks (
  id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id VARCHAR(36) NOT NULL,
  bookmark_user_id VARCHAR(36) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (bookmark_user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_bookmark (user_id, bookmark_user_id),
  INDEX idx_user (user_id),
  INDEX idx_bookmark (bookmark_user_id)
) ENGINE=InnoDB COMMENT 'User bookmarks table';

CREATE INDEX idx_job_posts_created ON job_posts(created_at);