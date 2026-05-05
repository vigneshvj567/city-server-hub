import crypto from "crypto";
import * as mobilenet from "@tensorflow-models/mobilenet";
import * as tf from "@tensorflow/tfjs";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";

export type FoodPrediction = {
  name: string;
  confidence: number;
  sourceLabel: string;
};

const FOOD_CONFIDENCE_THRESHOLD = 0.18;
const MAX_PREDICTIONS = 3;

type TensorFlowBackend = "tensorflow" | "cpu";
type TensorFlowNodeModule = {
  node?: {
    decodeImage: (content: Uint8Array | Buffer, channels?: number) => tf.Tensor3D;
  };
};

const canonicalMatchers: Array<{ matcher: RegExp; keyword: string }> = [
  { matcher: /pizza|pizza pie/i, keyword: "pizza" },
  { matcher: /cheeseburger|hamburger|burger/i, keyword: "burger" },
  { matcher: /hot dog|hotdog|frankfurter/i, keyword: "hot dog" },
  { matcher: /burrito|wrap/i, keyword: "wrap" },
  { matcher: /taco/i, keyword: "taco" },
  { matcher: /sandwich|sub|panini/i, keyword: "sandwich" },
  { matcher: /bagel/i, keyword: "bagel" },
  { matcher: /pretzel/i, keyword: "pretzel" },
  { matcher: /dough|donut/i, keyword: "donut" },
  { matcher: /waffle/i, keyword: "waffle" },
  { matcher: /pasta|spaghetti|macaroni/i, keyword: "pasta" },
  { matcher: /noodle|ramen/i, keyword: "noodles" },
  { matcher: /fried rice|rice bowl|risotto/i, keyword: "rice" },
  { matcher: /omelet|omelette/i, keyword: "omelette" },
  { matcher: /soup|broth|bisque/i, keyword: "soup" },
  { matcher: /salad/i, keyword: "salad" },
  { matcher: /sushi/i, keyword: "sushi" },
  { matcher: /shawarma|gyro|kebab/i, keyword: "shawarma" },
  { matcher: /french loaf|garlic bread|breadstick/i, keyword: "bread" },
  { matcher: /ice cream|gelato/i, keyword: "ice cream" },
  { matcher: /cake|cheesecake/i, keyword: "cake" },
  { matcher: /cookie|biscuit/i, keyword: "cookie" },
  { matcher: /espresso|cappuccino|coffee/i, keyword: "coffee" },
];

const whitelistedTokens = new Set([
  "pizza",
  "burger",
  "hot",
  "dog",
  "wrap",
  "taco",
  "sandwich",
  "bagel",
  "pretzel",
  "donut",
  "waffle",
  "pasta",
  "noodles",
  "rice",
  "omelette",
  "soup",
  "salad",
  "sushi",
  "shawarma",
  "bread",
  "ice",
  "cream",
  "cake",
  "cookie",
  "coffee",
]);

let modelPromise: Promise<mobilenet.MobileNet> | null = null;
let backendPromise: Promise<TensorFlowBackend> | null = null;
let tfNodeModule: TensorFlowNodeModule | null = null;

async function ensureBackend() {
  if (!backendPromise) {
    backendPromise = (async () => {
      try {
        tfNodeModule = (await import("@tensorflow/tfjs-node")) as TensorFlowNodeModule;
        await tf.setBackend("tensorflow");
        await tf.ready();
        return "tensorflow" as const;
      } catch {
        await import("@tensorflow/tfjs-backend-cpu");
        await tf.setBackend("cpu");
        await tf.ready();
        return "cpu" as const;
      }
    })();
  }

  return backendPromise;
}

function getModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      await ensureBackend();
      return mobilenet.load({ version: 2, alpha: 1 });
    })();
  }

  return modelPromise;
}

function rgbaToRgbTensor(data: Uint8Array, width: number, height: number) {
  return tf.tidy(() => {
    const rgbaTensor = tf.tensor3d(data, [height, width, 4], "int32");
    return tf.slice(rgbaTensor, [0, 0, 0], [height, width, 3]);
  });
}

async function decodeImageBuffer(buffer: Buffer, mimeType: string) {
  const backend = await ensureBackend();

  if (backend === "tensorflow" && tfNodeModule?.node?.decodeImage) {
    return tfNodeModule.node.decodeImage(buffer, 3);
  }

  if (mimeType === "image/png") {
    const png = PNG.sync.read(buffer);
    return rgbaToRgbTensor(png.data, png.width, png.height);
  }

  if (mimeType === "image/jpeg" || mimeType === "image/jpg") {
    const image = jpeg.decode(buffer, { useTArray: true });
    return rgbaToRgbTensor(image.data, image.width, image.height);
  }

  throw new Error("Only PNG and JPEG images are supported");
}

function normalizeKeyword(label: string) {
  const normalized = label.toLowerCase().trim();
  const matchedKeywords = canonicalMatchers
    .filter((entry) => entry.matcher.test(normalized))
    .map((entry) => entry.keyword);

  if (matchedKeywords.length > 0) {
    return Array.from(new Set(matchedKeywords));
  }

  const tokens = normalized.match(/[a-z]+/g) ?? [];
  const safeTokens = tokens.filter((token) => whitelistedTokens.has(token));

  if (safeTokens.includes("hot") && safeTokens.includes("dog")) {
    return ["hot dog"];
  }

  if (safeTokens.includes("ice") && safeTokens.includes("cream")) {
    return ["ice cream"];
  }

  return Array.from(new Set(safeTokens)).slice(0, 1);
}

function normalizePredictions(
  rawPredictions: Array<{ className: string; probability: number }>,
) {
  const predictionsByKeyword = new Map<string, FoodPrediction>();

  for (const prediction of rawPredictions) {
    if (prediction.probability < FOOD_CONFIDENCE_THRESHOLD) {
      continue;
    }

    const normalizedKeywords = prediction.className
      .split(",")
      .flatMap((part) => normalizeKeyword(part));

    for (const keyword of normalizedKeywords) {
      const existing = predictionsByKeyword.get(keyword);
      if (!existing || prediction.probability > existing.confidence) {
        predictionsByKeyword.set(keyword, {
          name: keyword,
          confidence: Number(prediction.probability.toFixed(4)),
          sourceLabel: prediction.className,
        });
      }
    }
  }

  return Array.from(predictionsByKeyword.values())
    .sort((left, right) => right.confidence - left.confidence)
    .slice(0, MAX_PREDICTIONS);
}

export function createImageSearchCacheKey(buffer: Buffer) {
  return crypto.createHash("sha1").update(buffer).digest("hex");
}

export async function warmFoodImageSearchModel() {
  await getModel();
}

export async function classifyFoodImage(buffer: Buffer, mimeType: string) {
  const imageTensor = await decodeImageBuffer(buffer, mimeType);

  try {
    const model = await getModel();
    const rawPredictions = await model.classify(imageTensor, 6);
    return normalizePredictions(rawPredictions);
  } finally {
    imageTensor.dispose();
  }
}