const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Avoid Metro watcher crashes on transient Gradle build folders inside node_modules (Windows).
config.resolver.blockList = [
  /node_modules[\\/].*[\\/]android[\\/]build[\\/].*/,
  /node_modules[\\/].*[\\/]ios[\\/]build[\\/].*/,
];

module.exports = config;
