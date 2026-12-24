module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: ['./babel-plugin-single-icons.js', 'react-native-reanimated/plugin'],
  };
};
