const webpack = require("webpack");
const fs = require("fs");
const TerserJSPlugin = require("terser-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");
const CssMinimizerPlugin = require("css-minimizer-webpack-plugin");
const workboxPlugin = require("workbox-webpack-plugin");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const sharp = require("sharp");
const path = require("path");

// Pengganti webpack-pwa-manifest (tidak terawat, menarik jimp lama yang
// rentan): menghasilkan manifest.json + ikon berbagai ukuran yang setara.
class PwaManifestPlugin {
  apply(compiler) {
    const sizes = [96, 128, 192, 256, 384, 512];
    compiler.hooks.thisCompilation.tap("PwaManifestPlugin", (compilation) => {
      compilation.hooks.processAssets.tapPromise(
        {
          name: "PwaManifestPlugin",
          stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
        },
        async () => {
          const iconSrc = path.resolve(__dirname, "src/assets/images/icon.png");
          const icons = [];
          for (const size of [...sizes].reverse()) {
            const filename = `assets/images/icons/icon_${size}x${size}.png`;
            const buffer = await sharp(iconSrc).resize(size, size).png().toBuffer();
            compilation.emitAsset(filename, new webpack.sources.RawSource(buffer));
            icons.push({ src: filename, sizes: `${size}x${size}`, type: "image/png" });
          }
          const manifest = {
            icons,
            name: "ESPN Live Soccer Scores",
            short_name: "ESPN",
            orientation: "portrait",
            display: "standalone",
            start_url: "/index.html",
            description: "Get Latest Soccer Match Score updates only on ESPN",
            theme_color: "#ee1c25",
            background_color: "#ee1c25",
            gcm_sender_id: "408843223007",
          };
          compilation.emitAsset(
            "manifest.json",
            new webpack.sources.RawSource(JSON.stringify(manifest, null, 2))
          );
        }
      );
    });
  }
}


// Pengganti html-webpack-plugin (menarik html-minifier-terser yang rentan
// tanpa fix): menghasilkan index.html dari template + injeksi bundle/css.
class IndexHtmlPlugin {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap("IndexHtmlPlugin", (compilation) => {
      compilation.hooks.processAssets.tap(
        {
          name: "IndexHtmlPlugin",
          stage: webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL,
        },
        () => {
          const template = fs.readFileSync(
            path.resolve(__dirname, "src/index.html"),
            "utf8"
          );
          const icon = fs.readFileSync(
            path.resolve(__dirname, "src/assets/images/icon.png")
          );
          compilation.emitAsset("icon.png", new webpack.sources.RawSource(icon));
          const head =
            '<meta name="author" content="Gunali Rezqi Mauludi">' +
            '<meta name="description" content="live soccer scores from across the world">' +
            '<meta name="theme-color" content="#ee1c25">' +
            '<link rel="manifest" href="manifest.json">' +
            '<link rel="icon" href="icon.png">' +
            '<link href="index.css" rel="stylesheet">';
          const html = template
            .replace("</head>", `${head}</head>`)
            .replace("</body>", '<script src="bundle.js"></script></body>');
          compilation.emitAsset("index.html", new webpack.sources.RawSource(html));
        }
      );
    });
  }
}

module.exports = {
  entry: {
    index: "./src/app.js",
  },
  output: {
    filename: "bundle.js",
    path: path.resolve(__dirname, "dist"),
  },
  module: {
    rules: [
      {
        // Template komponen HTML dipakai apa adanya sebagai string.
        test: /\.html$/i,
        type: "asset/source",
      },
      {
        // CSS komponen di-import sebagai string untuk shadow DOM.
        test: /\.css$/i,
        use: [{ loader: "css-loader", options: { exportType: "string" } }],
      },
      {
        test: /\.scss$/,
        include: [path.resolve(__dirname, "src/scss")],
        use: [
          MiniCssExtractPlugin.loader,
          "css-loader",
          {
            loader: "postcss-loader",
            options: { postcssOptions: { plugins: [require("autoprefixer")] } },
          },
          {
            loader: "sass-loader",
            options: {
              sassOptions: {
                silenceDeprecations: ["import", "global-builtin", "color-functions", "slash-div"],
              },
            },
          },
        ],
      },
      {
        test: /\.(woff|woff2|eot|ttf)$/i,
        type: "asset",
        parser: { dataUrlCondition: { maxSize: 1024 } },
        generator: { filename: "assets/fonts/[name][ext]" },
      },
      {
        test: /\.(jpe?g|png|gif|svg)$/i,
        type: "asset/resource",
        generator: { filename: "assets/images/[name][ext]" },
      },
    ],
  },
  resolve: {
    alias: {
      src: path.resolve(__dirname, "src/"),
      scss: path.resolve(__dirname, "src/scss"),
      component: path.resolve(__dirname, "src/script/component/"),
      data: path.resolve(__dirname, "src/script/data/"),
      helper: path.resolve(__dirname, "src/script/helper/"),
      utils: path.resolve(__dirname, "src/script/utils/"),
      view: path.resolve(__dirname, "src/script/view"),
    },
  },
  target: "web",
  optimization: {
    minimizer: [new TerserJSPlugin({}), new CssMinimizerPlugin({})],
  },
  plugins: [
    new webpack.ProvidePlugin({
      $: "jquery",
      jQuery: "jquery",
    }),
    new workboxPlugin.InjectManifest({
      swSrc: "./src/service-worker.js",
      swDest: "service-worker.js",
    }),
    new PwaManifestPlugin(),
    new IndexHtmlPlugin(),
    new MiniCssExtractPlugin(),
    new CopyWebpackPlugin({
      patterns: [
        { from: "src/assets/images/logo", to: "assets/images/logo" },
        { from: "src/assets/images/leagues", to: "assets/images/leagues" },
        { from: "src/assets/images/illustration", to: "assets/images/illustration" },
      ],
    }),
  ],
};
