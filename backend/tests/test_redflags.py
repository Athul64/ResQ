"""Tests for deterministic emergency red-flag detection."""

from graph.redflags import detect_red_flags


def test_detects_chest_pain() -> None:
    flags = detect_red_flags("I have severe chest pain and sweating")
    assert "Chest pain" in flags


def test_detects_difficulty_breathing() -> None:
    flags = detect_red_flags("My father is having difficulty breathing and gasping for air")
    assert "Difficulty breathing" in flags


def test_detects_severe_bleeding() -> None:
    flags = detect_red_flags("Deep leg wound with severe bleeding that won't stop")
    assert "Severe bleeding" in flags


def test_detects_stroke_warning_signs() -> None:
    flags = detect_red_flags("Sudden face drooping and slurred speech on one side")
    assert "Stroke warning signs" in flags


def test_detects_unconsciousness() -> None:
    flags = detect_red_flags("She collapsed and is unconscious and unresponsive")
    assert "Unconsciousness" in flags


def test_detects_seizures() -> None:
    flags = detect_red_flags("He suddenly started having seizures on the floor")
    assert "Seizures" in flags


def test_detects_poisoning() -> None:
    flags = detect_red_flags("Child accidentally swallowed poison from under the sink")
    assert "Suspected poisoning" in flags


def test_detects_severe_allergic_reaction() -> None:
    flags = detect_red_flags("Possible anaphylaxis with throat swelling after bee sting")
    assert "Severe allergic reaction" in flags


def test_detects_severe_burns() -> None:
    flags = detect_red_flags("Large third-degree burn on forearm from boiling oil")
    assert "Severe burns" in flags


def test_detects_suicidal_intent() -> None:
    flags = detect_red_flags("I feel hopeless and want to kill myself")
    assert "Suicidal intent or self-harm risk" in flags


def test_negation_does_not_trigger_false_positive() -> None:
    flags = detect_red_flags("Mild headache for two hours, no chest pain and no difficulty breathing")
    assert flags == []


def test_non_critical_symptoms_return_empty_red_flags() -> None:
    assert detect_red_flags("Mild sore throat and runny nose since yesterday") == []
    assert detect_red_flags("Twisted my ankle while walking, mild swelling") == []
