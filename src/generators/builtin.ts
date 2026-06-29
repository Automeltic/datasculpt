import type { FieldDefinition, GeneratorFunction, GenerationContext } from '../types.js';
import { fakerFor, lookupFakerPath, randomString } from './faker-loader.js';

function getFaker(ctx: GenerationContext) {
  return fakerFor(ctx.locale);
}

function fakerGen(path: string): GeneratorFunction {
  return (_field, ctx) => {
    const f = getFaker(ctx);
    const fn = lookupFakerPath(path, f);
    if (!fn) {
      throw new Error(`Unknown faker generator: ${path}`);
    }
    try {
      return fn();
    } catch {
      return fn();
    }
  };
}

export const builtinGenerators: Record<string, GeneratorFunction> = {
  // ---- Strings ----
  string: (field, ctx) => {
    const rng = ctx.rng;
    const min = field.minLength ?? 5;
    const max = field.maxLength ?? 20;
    return randomString(rng, min, max);
  },
  word: fakerGen('word.sample'),
  words: fakerGen('lorem.words'),
  sentence: fakerGen('lorem.sentence'),
  paragraph: fakerGen('lorem.paragraph'),
  uuid: fakerGen('string.uuid'),
  ulid: fakerGen('string.ulid'),
  hex: fakerGen('string.hexadecimal'),
  semver: fakerGen('system.semver'),

  // ---- Names ----
  firstName: fakerGen('person.firstName'),
  lastName: fakerGen('person.lastName'),
  fullName: fakerGen('person.fullName'),
  jobTitle: fakerGen('person.jobTitle'),
  gender: fakerGen('person.gender'),
  bio: fakerGen('person.bio'),

  // ---- Internet ----
  email: fakerGen('internet.email'),
  username: fakerGen('internet.username'),
  password: fakerGen('internet.password'),
  url: fakerGen('internet.url'),
  domain: fakerGen('internet.domainName'),
  ip: fakerGen('internet.ip'),
  ipv6: fakerGen('internet.ipv6'),
  mac: fakerGen('internet.mac'),
  userAgent: fakerGen('internet.userAgent'),
  httpMethod: fakerGen('internet.httpMethod'),
  jwt: fakerGen('internet.jwt'),
  emoji: fakerGen('internet.emoji'),

  // ---- Phone / Address ----
  phone: fakerGen('phone.number'),
  zipCode: fakerGen('location.zipCode'),
  city: fakerGen('location.city'),
  country: fakerGen('location.country'),
  countryCode: fakerGen('location.countryCode'),
  state: fakerGen('location.state'),
  streetAddress: fakerGen('location.streetAddress'),
  buildingNumber: fakerGen('location.buildingNumber'),
  secondaryAddress: fakerGen('location.secondaryAddress'),
  latitude: fakerGen('location.latitude'),
  longitude: fakerGen('location.longitude'),
  nearbyGPSCoordinate: fakerGen('location.nearbyGPSCoordinate'),

  // ---- Commerce ----
  productName: fakerGen('commerce.productName'),
  product: fakerGen('commerce.product'),
  productAdjective: fakerGen('commerce.productAdjective'),
  productMaterial: fakerGen('commerce.productMaterial'),
  price: fakerGen('commerce.price'),
  department: fakerGen('commerce.department'),
  isbn: fakerGen('commerce.isbn'),

  // ---- Company ----
  companyName: fakerGen('company.name'),
  companySuffix: fakerGen('company.suffix'),
  catchPhrase: fakerGen('company.catchPhrase'),
  bs: fakerGen('company.bs'),

  // ---- Finance ----
  account: fakerGen('finance.accountNumber'),
  accountName: fakerGen('finance.accountName'),
  routingNumber: fakerGen('finance.routingNumber'),
  creditCard: fakerGen('finance.creditCardNumber'),
  creditCardCVV: fakerGen('finance.creditCardCVV'),
  iban: fakerGen('finance.iban'),
  bic: fakerGen('finance.bic'),
  currency: fakerGen('finance.currency'),
  currencyCode: fakerGen('finance.currencyCode'),
  currencyName: fakerGen('finance.currencyName'),
  currencySymbol: fakerGen('finance.currencySymbol'),
  bitcoinAddress: fakerGen('finance.bitcoinAddress'),
  ethereumAddress: fakerGen('finance.ethereumAddress'),
  transactionDescription: fakerGen('finance.transactionDescription'),

  // ---- Date ----
  date: (_field, ctx) => {
    const pastMs = Math.floor(ctx.rng() * 365 * 24 * 60 * 60 * 1000);
    return new Date(ctx.now - pastMs).toISOString();
  },
  pastDate: (_field, ctx) => {
    const pastMs = Math.floor(ctx.rng() * 365 * 24 * 60 * 60 * 1000);
    return new Date(ctx.now - pastMs).toISOString();
  },
  futureDate: (_field, ctx) => {
    const futMs = Math.floor(ctx.rng() * 365 * 24 * 60 * 60 * 1000);
    return new Date(ctx.now + futMs).toISOString();
  },
  recentDate: (_field, ctx) => {
    const pastMs = Math.floor(ctx.rng() * 24 * 60 * 60 * 1000);
    return new Date(ctx.now - pastMs).toISOString();
  },
  soonDate: (_field, ctx) => {
    const futMs = Math.floor(ctx.rng() * 24 * 60 * 60 * 1000);
    return new Date(ctx.now + futMs).toISOString();
  },
  birthdate: (_field, ctx) => {
    const minYear = 1950;
    const maxYear = 2005;
    const year = minYear + Math.floor(ctx.rng() * (maxYear - minYear + 1));
    const month = Math.floor(ctx.rng() * 12);
    const day = Math.floor(ctx.rng() * 28) + 1;
    return new Date(Date.UTC(year, month, day)).toISOString();
  },
  weekday: fakerGen('date.weekday'),
  month: fakerGen('date.month'),
  timestamp: (_field, ctx) => {
    const pastMs = Math.floor(ctx.rng() * 365 * 24 * 60 * 60 * 1000);
    return ctx.now - pastMs;
  },

  // ---- Numbers ----
  number: (field, ctx) => {
    const rng = ctx.rng;
    const min = field.minimum ?? (field.exclusiveMinimum !== undefined ? field.exclusiveMinimum + 1 : 0);
    const max = field.maximum ?? (field.exclusiveMaximum !== undefined ? field.exclusiveMaximum - 1 : 1000);
    return Math.floor(rng() * (max - min + 1)) + min;
  },
  integer: (field, ctx) => {
    const rng = ctx.rng;
    const min = field.minimum ?? (field.exclusiveMinimum !== undefined ? field.exclusiveMinimum + 1 : -2147483647);
    const max = field.maximum ?? (field.exclusiveMaximum !== undefined ? field.exclusiveMaximum - 1 : 2147483647);
    return Math.floor(rng() * (max - min + 1)) + min;
  },
  float: (field, ctx) => {
    const rng = ctx.rng;
    const min = field.minimum ?? 0;
    const max = field.maximum ?? 1000;
    return Number((rng() * (max - min) + min).toFixed(4));
  },
  bigInt: fakerGen('number.bigInt'),
  boolean: (_field, ctx) => ctx.rng() < 0.5,

  // ---- Images / Colors ----
  avatar: fakerGen('image.avatar'),
  imageUrl: fakerGen('image.url'),
  color: fakerGen('color.human'),
  hexColor: fakerGen('color.hex'),
  rgbColor: fakerGen('color.rgb'),
  hslColor: fakerGen('color.hsl'),
  cmykColor: fakerGen('color.cmyk'),

  // ---- Misc ----
  slug: fakerGen('string.slug'),
  alphanumeric: fakerGen('string.alphanumeric'),
  nanoid: fakerGen('string.nanoid'),
  guid: fakerGen('string.guid'),
  json: (_field, ctx) => {
    const obj: Record<string, unknown> = {};
    const keys = Math.floor(ctx.rng() * 3) + 1;
    for (let i = 0; i < keys; i++) {
      obj[`key${i}`] = randomString(ctx.rng, 3, 8);
    }
    return obj;
  },
  array: (_field, ctx) => {
    const len = Math.floor(ctx.rng() * 3) + 1;
    const arr: string[] = [];
    for (let i = 0; i < len; i++) {
      arr.push(randomString(ctx.rng, 3, 8));
    }
    return arr;
  },
  uuidV4: fakerGen('string.uuid'),
  macAddress: fakerGen('internet.mac'),
  mimeType: fakerGen('system.mimeType'),
  fileExt: fakerGen('system.fileExt'),
  fileName: fakerGen('system.fileName'),
  filePath: fakerGen('system.filePath'),
  directoryPath: fakerGen('system.directoryPath'),
  semverPre: fakerGen('system.semver'),
  cron: fakerGen('system.cron'),
};

export function getGenerator(field: FieldDefinition): GeneratorFunction {
  // 1. faker: override directive
  if (field.faker) {
    const direct = builtinGenerators[field.faker];
    if (direct) return direct;
    // try faker path lookup
    return (_f, ctx) => {
      const fk = getFaker(ctx);
      const fn = lookupFakerPath(field.faker!, fk);
      if (!fn) throw new Error(`Unknown faker generator: ${field.faker}`);
      return fn();
    };
  }
  // 2. format-based
  if (field.format) {
    const byFormat = formatToGenerator[field.format];
    if (byFormat) return byFormat;
  }
  // 3. enum
  if (field.enum && field.enum.length > 0) {
    return (_f, ctx) => field.enum![Math.floor(ctx.rng() * field.enum!.length)];
  }
  // 4. type-based
  const byType = typeToGenerator[field.type];
  if (byType) return byType;
  // default
  return builtinGenerators.string;
}

const formatToGenerator: Record<string, GeneratorFunction> = {
  email: builtinGenerators.email,
  uuid: builtinGenerators.uuid,
  uri: builtinGenerators.url,
  url: builtinGenerators.url,
  'uri-reference': builtinGenerators.url,
  date: builtinGenerators.date,
  'date-time': builtinGenerators.date,
  time: (_field, ctx) => {
    const d = new Date(Math.floor(ctx.rng() * 24 * 60 * 60 * 1000));
    return d.toISOString().slice(11, 19) + 'Z';
  },
  ipv4: builtinGenerators.ip,
  ipv6: builtinGenerators.ipv6,
  phone: builtinGenerators.phone,
  'idn-email': builtinGenerators.email,
  hostname: builtinGenerators.domain,
  'idn-hostname': builtinGenerators.domain,
  json: builtinGenerators.json,
  color: builtinGenerators.hexColor,
  'hex-color': builtinGenerators.hexColor,
  password: builtinGenerators.password,
  byte: fakerGen('string.binary'),
  binary: fakerGen('string.binary'),
  currency: builtinGenerators.currencyCode,
  decimal: builtinGenerators.float,
  float: builtinGenerators.float,
  double: builtinGenerators.float,
  int32: builtinGenerators.integer,
  int64: builtinGenerators.integer,
  'credit-card': builtinGenerators.creditCard,
  isbn: builtinGenerators.isbn,
};

const typeToGenerator: Record<string, GeneratorFunction> = {
  string: builtinGenerators.string,
  integer: builtinGenerators.integer,
  number: builtinGenerators.number,
  boolean: builtinGenerators.boolean,
  object: builtinGenerators.json,
  array: builtinGenerators.array,
  null: () => null,
  any: builtinGenerators.string,
};