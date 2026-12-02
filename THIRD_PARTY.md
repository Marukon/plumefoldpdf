# 源码与第三方组件

叠翎PDF 的应用代码按 GNU Affero General Public License v3（见 LICENSE）分发。以下发行资产保留原许可：

| 组件 | 本项目用途 | 版本 / 上游 |
| --- | --- | --- |
| MuPDF.js | PDF 与图片解析、缩略图、页面绘制、图像优化 | [mupdf 1.28.6](https://www.npmjs.com/package/mupdf/v/1.28.6)，[MuPDF.js 源码](https://github.com/ArtifexSoftware/mupdf.js)；AGPL-3.0-or-later。原许可证在 assets/vendor/mupdf/LICENSE。 |
| qpdf-wasm | 跨来源页面组装、交互资源、AES 保护与线性化 | [@jspawn/qpdf-wasm 0.0.2](https://www.npmjs.com/package/@jspawn/qpdf-wasm/v/0.0.2)，[WASM 构建源码](https://github.com/jsscheller/qpdf-wasm)、[qpdf](https://github.com/qpdf/qpdf)；Apache-2.0。 |
| JSZip | 将全部已生成分册写入一个 ZIP | [JSZip](https://github.com/Stuk/jszip)；发行文件自带版本头，MIT / GPLv3 双许可，采用 MIT。许可证在 assets/vendor/jszip/LICENSE.markdown。 |
| Gradle Wrapper | 重建 Android 工程 | [Gradle 9.2.1](https://github.com/gradle/gradle/tree/v9.2.1)，Apache-2.0。 |

assets 路径以 app/src/main 为起点。测试图册在 tests/mobile.mjs 内以矢量指令生成；界面图标与空状态插图是本项目的 SVG。