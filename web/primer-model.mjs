// Two input fragments, one head, scalar values +1 and -1, a binary output head.
const sigmoid = logit => 1 / (1 + Math.exp(-logit));
const attention = x => sigmoid((x - 1) / Math.SQRT2);
const score = x => 3 * (2 * attention(x) - 1);

export function predict(x, bias, rate) {
  const weight = attention(x);
  const logit = score(x) + bias;
  const probability = sigmoid(logit);
  const nextBias = bias + rate * (1 - probability);
  const after = sigmoid(score(x) + nextBias);
  return {
    weight, value: 2 * weight - 1, logit, probability, loss: -Math.log(probability),
    nextBias, after, nextLoss: -Math.log(after),
    // A second, fixed example has the opposite target and x = 0.
    other: sigmoid(-score(0) - bias), otherAfter: sigmoid(-score(0) - nextBias),
  };
}

export function kvBytes(tokens, heads) {
  return tokens * 32 * 2 * heads * 128 * 2;
}
