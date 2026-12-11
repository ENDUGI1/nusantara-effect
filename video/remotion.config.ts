import { Config } from "@remotion/cli/config";

Config.setEntryPoint("./src/index.ts");
Config.setVideoImageFormat("jpeg");
Config.setCodec("h264");
// CRF 23: kompromi ukuran berkas vs mutu untuk grafik datar dan teks
Config.setCrf(23);
