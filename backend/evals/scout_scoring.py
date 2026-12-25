"""How much of the real fix did a prediction find?"""


def score_files(predicted: list, truth: list) -> dict:
    found = len(set(predicted) & set(truth))
    return {
        "recall": found / len(set(truth)),
        "precision": found / len(set(predicted)) if predicted else 0.0,
        "hit": found > 0,
    }
